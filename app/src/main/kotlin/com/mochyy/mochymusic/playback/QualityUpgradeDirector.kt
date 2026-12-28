package com.mochyy.mochymusic.playback

import android.os.SystemClock
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import com.mochyy.mochymusic.module.SourceStream
import com.mochyy.mochymusic.playback.audio.AudioSpectrum
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import timber.log.Timber
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.pow

/**
 * Seamlessly upgrades a currently playing lossy stream (e.g. YouTube Opus/AAC) into a lossless
 * copy (e.g. Monochrome FLAC) once resolved in the background:
 * 1. Resolves the lossless copy off the main thread without interrupting playback.
 * 2. Prepares a muted standby ExoPlayer at the current position, verifies duration parity.
 * 3. Lines up playback clocks and audio onsets via [AudioSpectrum] + [QualityAutoUpgrade.compare].
 * 4. Matches perceived loudness and performs a smooth 600ms cosine crossfade into the lossless copy.
 */
@UnstableApi
internal class QualityUpgradeDirector(
    private val scope: () -> CoroutineScope,
    private val host: Host,
) {
    data class Found(
        val mediaId: String,
        val providerId: String,
        val providerName: String,
        val stream: SourceStream,
        val fromCodec: String,
        val toCodec: String,
    )

    interface Host {
        val currentPlayer: ExoPlayer
        fun canSwap(): Boolean
        suspend fun find(mediaId: String): Found?
        fun onMissed(mediaId: String)
        fun createStandby(found: Found, positionMs: Long): ExoPlayer
        fun spectrumOf(player: ExoPlayer): AudioSpectrum?
        fun setMatchGain(player: ExoPlayer, gain: Float)
        fun volumeFor(share: Float): Float
        fun promote(standby: ExoPlayer, outgoing: ExoPlayer, found: Found)
        fun finish(outgoing: ExoPlayer)
        fun discard(standby: ExoPlayer)
    }

    private val _notice = MutableStateFlow<QualityUpgradeNotice?>(null)
    val notice: StateFlow<QualityUpgradeNotice?> = _notice.asStateFlow()

    private var job: Job? = null
    private var activeMediaId: String? = null
    private var standbyPlayer: ExoPlayer? = null
    private var startLatencyMs: Long = FirstStartLatencyMs

    fun start(mediaId: String) {
        if (job?.isActive == true && activeMediaId == mediaId) return
        cancel()
        activeMediaId = mediaId
        job = scope().launch {
            try {
                runUpgrade(mediaId)
            } catch (ce: CancellationException) {
                throw ce
            } catch (t: Throwable) {
                Timber.tag(Tag).w(t, "Quality upgrade failed for $mediaId")
            } finally {
                standbyPlayer?.let { p ->
                    standbyPlayer = null
                    runCatching { host.discard(p) }
                }
                if (activeMediaId == mediaId) {
                    activeMediaId = null
                    _notice.value = null
                }
            }
        }
    }

    fun cancel() {
        job?.cancel()
        job = null
        activeMediaId = null
        _notice.value = null
        standbyPlayer?.let { p ->
            standbyPlayer = null
            runCatching { host.discard(p) }
        }
    }

    private suspend fun runUpgrade(mediaId: String) {
        val found = withContext(Dispatchers.IO) { host.find(mediaId) }
        if (found == null) {
            host.onMissed(mediaId)
            return
        }
        val main = host.currentPlayer
        if (!stillSamePlayingSong(main, mediaId) || !host.canSwap()) return
        val mainDuration = main.duration
        if (mainDuration != C.TIME_UNSET && mainDuration > 0L && mainDuration - main.currentPosition < MinRoomMs) return

        val startPos = (main.currentPosition + LoadLeadMs).coerceAtLeast(0L)
        val standby = host.createStandby(found, startPos)
        standbyPlayer = standby

        standby.volume = 0f
        standby.playWhenReady = false
        standby.prepare()

        if (!awaitReady(standby, SeekTimeoutMs)) return
        if (!stillSamePlayingSong(main, mediaId) || !host.canSwap()) return

        // Verify recording duration parity before swapping so edits/MVs never misalign
        val copyDuration = standby.duration
        if (mainDuration != C.TIME_UNSET && copyDuration != C.TIME_UNSET &&
            !QualityAutoUpgrade.durationMatches(mainDuration, copyDuration)
        ) {
            Timber.tag(Tag).i("Duration mismatch for $mediaId: main=${mainDuration}ms copy=${copyDuration}ms")
            host.onMissed(mediaId)
            return
        }

        // Line up standby player clock with main player
        var offsetMs = 0L
        if (!syncStart(standby, main, offsetMs)) return
        val initialDrift = measureDrift(standby, main) ?: return
        if (abs(initialDrift) > ClockToleranceMs) {
            if (!syncStart(standby, main, offsetMs - initialDrift)) return
            val secondDrift = measureDrift(standby, main) ?: return
            if (abs(secondDrift) > LooseToleranceMs) return
        }

        // Compare audio spectra silently to refine master offset & perceived loudness difference
        val match = listenToBoth(standby, main)
        if (!stillSamePlayingSong(main, mediaId) || !host.canSwap()) return
        if (match != null && match.sure && abs(match.lagMs) > MusicToleranceMs) {
            offsetMs -= match.lagMs
            if (!syncStart(standby, main, offsetMs)) return
            val verifiedDrift = measureDrift(standby, main) ?: return
            if (abs(verifiedDrift - offsetMs) > LooseToleranceMs) return
        }

        // Match loudness gently so transitioning from compressed Opus to Lossless FLAC doesn't jump
        val levelDb = match?.levelDb
        if (levelDb != null && levelDb > MinTrimDb) {
            val trimDb = (-levelDb).coerceIn(-MaxTrimDb, 0f)
            host.setMatchGain(standby, 10f.pow(trimDb / 20f))
        }

        if (!stillSamePlayingSong(main, mediaId) || !host.canSwap()) return
        val remaining = if (main.duration > 0L) main.duration - main.currentPosition else Long.MAX_VALUE
        if (remaining < MinRoomMs) return

        val actualOffset = standby.currentPosition - main.currentPosition
        _notice.value = QualityUpgradeNotice(mediaId, found.fromCodec, found.toCodec, found.providerName)
        standbyPlayer = null
        host.promote(standby, main, found)
        try {
            fade(standby, main, actualOffset)
        } finally {
            standby.volume = host.volumeFor(1f)
            host.finish(main)
        }
    }

    private fun stillSamePlayingSong(main: ExoPlayer, mediaId: String): Boolean =
        host.currentPlayer === main &&
            main.currentMediaItem?.mediaId == mediaId &&
            main.isPlaying

    private suspend fun syncStart(copy: ExoPlayer, main: ExoPlayer, offsetMs: Long): Boolean {
        copy.pause()
        val target = (main.currentPosition + StartLeadMs + offsetMs + startLatencyMs).coerceAtLeast(0L)
        copy.seekTo(target)
        if (!awaitReady(copy, DirectSwitchSeekTimeoutMs)) return false
        val wakeAt = SystemClock.elapsedRealtime() + PlayTimeoutMs
        while (SystemClock.elapsedRealtime() < wakeAt) {
            if (!main.isPlaying) return false
            val neededMainPos = target - offsetMs - startLatencyMs
            val wait = neededMainPos - main.currentPosition
            if (wait <= 8L) break
            delay(wait.coerceAtMost(FrameMs))
        }
        val playIssuedAt = SystemClock.elapsedRealtime()
        copy.play()
        val ready = withTimeoutOrNull(PlayTimeoutMs) {
            while (!copy.isPlaying) {
                if (copy.playerError != null || !main.isPlaying) return@withTimeoutOrNull false
                delay(10L)
            }
            true
        } ?: false
        if (ready) {
            val measured = (SystemClock.elapsedRealtime() - playIssuedAt).coerceIn(10L, MaxStartCorrectionMs)
            startLatencyMs = (startLatencyMs + measured) / 2
        }
        return ready
    }

    private suspend fun measureDrift(copy: ExoPlayer, main: ExoPlayer): Long? {
        val settleUntil = SystemClock.elapsedRealtime() + SettleMs
        while (SystemClock.elapsedRealtime() < settleUntil) {
            if (!copy.isPlaying || !main.isPlaying) return null
            listen(copy, main)
            delay(FrameMs)
        }
        val drifts = ArrayList<Long>(DriftSamples)
        repeat(DriftSamples) {
            if (!copy.isPlaying || !main.isPlaying) return null
            drifts += copy.currentPosition - main.currentPosition
            listen(copy, main)
            delay(FrameMs)
        }
        drifts.sort()
        return drifts[drifts.size / 2]
    }

    private suspend fun listenToBoth(copy: ExoPlayer, main: ExoPlayer): CopyMatch? {
        val until = SystemClock.elapsedRealtime() + ListenMs
        while (SystemClock.elapsedRealtime() < until) {
            if (!copy.isPlaying || !main.isPlaying) return null
            listen(copy, main)
            delay(FrameMs)
        }
        val mainAt = main.currentPosition
        val copyAt = copy.currentPosition
        val mainFrames = host.spectrumOf(main)?.frames(mainAt - LookBackMs, mainAt + LookAheadMs).orEmpty()
        val copyFrames = host.spectrumOf(copy)?.frames(copyAt - LookBackMs, copyAt + LookAheadMs).orEmpty()
        return withContext(Dispatchers.Default) { QualityAutoUpgrade.compare(mainFrames, copyFrames) }
    }

    private fun listen(copy: ExoPlayer, main: ExoPlayer) {
        host.spectrumOf(copy)?.listen()
        host.spectrumOf(main)?.listen()
    }

    private suspend fun fade(copy: ExoPlayer, outgoing: ExoPlayer, offsetMs: Long) {
        var heardMs = 0L
        var last = SystemClock.elapsedRealtime()
        while (heardMs < FadeMs) {
            delay(FrameMs)
            val now = SystemClock.elapsedRealtime()
            if (!copy.playWhenReady || copy.playbackState != Player.STATE_READY) return
            if (abs(copy.currentPosition - outgoing.currentPosition - offsetMs) > BrokenAlignmentMs) return
            if (copy.isPlaying) heardMs += now - last
            last = now
            val progress = (heardMs.toFloat() / FadeMs).coerceIn(0f, 1f)
            val share = ((1.0 - cos(PI * progress)) / 2.0).toFloat()
            copy.volume = host.volumeFor(share)
            outgoing.volume = host.volumeFor(1f - share)
        }
    }

    private suspend fun awaitReady(player: ExoPlayer, timeoutMs: Long): Boolean = withTimeoutOrNull(timeoutMs) {
        while (player.playbackState != Player.STATE_READY) {
            if (player.playerError != null || player.playbackState == Player.STATE_IDLE || player.playbackState == Player.STATE_ENDED) {
                return@withTimeoutOrNull false
            }
            delay(WaitPollMs)
        }
        true
    } ?: false

    private companion object {
        const val Tag = "QualityUpgrade"
        const val LoadLeadMs = 1_500L
        const val SeekTimeoutMs = 6_000L
        const val PlayTimeoutMs = 1_800L
        const val StartLeadMs = 300L
        const val FirstStartLatencyMs = 60L
        const val MaxStartCorrectionMs = 80L
        const val SettleMs = 600L
        const val DriftSamples = 10
        const val ClockToleranceMs = 30L
        const val LooseToleranceMs = 80L
        const val DirectSwitchSeekTimeoutMs = 2_500L
        const val MusicToleranceMs = 12L
        const val ListenMs = 1_100L
        const val LookBackMs = 1_800L
        const val LookAheadMs = 400L
        const val MinRoomMs = 8_000L
        const val MaxTrimDb = 12f
        const val MinTrimDb = 0.4f
        const val FadeMs = 600L
        const val BrokenAlignmentMs = 180L
        const val FrameMs = 16L
        const val WaitPollMs = 50L
    }
}
