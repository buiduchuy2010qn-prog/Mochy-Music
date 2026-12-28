// PassSink.kt

package com.mochyy.mochymusic.playback.audio.pass

import androidx.media3.common.AudioAttributes
import androidx.media3.common.AuxEffectInfo
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.audio.AudioSink
import com.mochyy.mochymusic.playback.audio.SincResampler
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs

/** plays one player's songs to audio pass's exclusive output; handles direct integer packing, optional dithered volume, and native-rate SincResampler */
@UnstableApi
class PassSink(private val pass: AudioPass) : AudioSink {

    private var listener: AudioSink.Listener? = null
    private var attributes = AudioAttributes.DEFAULT
    private var skipSilence = false
    private var playing = false
    private var muted = false

    private var input: Format? = null
    private var source: Format? = null
    private var sourceBits = 16
    private var transport: PassTransport? = null
    private var transportPlaying = false

    private var startUs = C.TIME_UNSET
    private var writtenFrames = 0L
    private var queuedFrames = 0L
    private var pending: ByteBuffer? = null
    private var pendingSource: ByteBuffer? = null
    private var draining = false
    private var exact = true

    private var resampler: SincResampler? = null
    private var planes = Array(2) { FloatArray(0) }
    private var resampled = Array(2) { FloatArray(0) }
    private val dither = PassPcm.Tpdf()

    /** whether this song can go out untouched right now */
    fun canTake(format: Format, source: Format?): Boolean = pass.canTake(format, source, this)

    /** the router hands over the file's own format with each song, so lossless and bit depth are known */
    fun configure(format: Format, source: Format?) {
        val bits = PassPcm.sourceBits(format.pcmEncoding, source?.pcmEncoding)
        val open = transport
        if (open != null && (open.sampleRate != format.sampleRate || open.channels != format.channelCount || open.bits < bits || resampler != null)) {
            closeTransport()
        }
        input = format
        this.source = source
        sourceBits = bits
        pending = null
        pendingSource = null
    }

    override fun configure(inputFormat: Format, specifiedBufferSize: Int, outputChannels: IntArray?) = configure(inputFormat, null)

    override fun handleBuffer(buffer: ByteBuffer, presentationTimeUs: Long, encodedAccessUnitCount: Int): Boolean {
        val format = input ?: return true
        val output = transport ?: openTransport(format)
        if (startUs == C.TIME_UNSET) {
            startUs = presentationTimeUs
        } else if (pending == null) {
            val expected = startUs + framesToUs(queuedFrames, output.sampleRate)
            if (abs(presentationTimeUs - expected) > 200_000) {
                startUs += presentationTimeUs - expected
                listener?.onPositionDiscontinuity()
            }
        }
        if (pending == null || pendingSource !== buffer) {
            pending = convert(buffer, format, output)
            pendingSource = buffer
        }
        val out = pending!!
        val frameBytes = output.channels * output.bits / 8
        if (out.hasRemaining()) {
            writtenFrames += output.write(out) / frameBytes
        }
        if (playing && !transportPlaying && writtenFrames > 0) startPlaying(output)
        if (out.hasRemaining()) return false
        buffer.position(buffer.limit())
        queuedFrames += out.limit() / frameBytes
        pending = null
        pendingSource = null
        return true
    }

    private fun openTransport(format: Format): PassTransport {
        val opened = pass.open(format, source, this)
        val nextResampler = if (opened.sampleRate != format.sampleRate) {
            SincResampler.create(format.sampleRate, opened.sampleRate, format.channelCount)
                ?: run {
                    runCatching { opened.release() }
                    pass.release(this)
                    throw PassFailure("couldn't create resampler ${format.sampleRate} -> ${opened.sampleRate}")
                }
        } else null
        resampler = nextResampler
        transport = opened
        transportPlaying = false
        exact = nextResampler == null
        pass.playing(
            transport = opened,
            sourceBits = sourceBits,
            source = source,
            exact = exact && opened.gain >= 0.9999f,
            resampledFrom = format.sampleRate.takeIf { it != opened.sampleRate },
        )
        return opened
    }

    private fun startPlaying(output: PassTransport) {
        output.play()
        transportPlaying = true
    }

    private var scratch: ByteBuffer? = null

    private fun convert(buffer: ByteBuffer, format: Format, output: PassTransport): ByteBuffer {
        val inBuf = buffer.duplicate()
        val channels = format.channelCount
        val frames = inBuf.remaining() / (PassPcm.bytesPerSample(format.pcmEncoding) * channels)
        val r = resampler
        val gain = output.gain
        if (r != null) {
            ensurePlanes(channels, frames)
            PassPcm.toPlanes(inBuf, format.pcmEncoding, channels, frames, planes)
            val maxOut = r.maxOutputFrames(frames)
            ensureResampled(channels, maxOut)
            val outFrames = r.process(planes, frames, resampled)
            val size = outFrames * output.channels * output.bits / 8
            val out = scratch?.takeIf { it.capacity() >= size }
                ?: ByteBuffer.allocateDirect(maxOf(size, 16_384)).order(ByteOrder.LITTLE_ENDIAN).also { scratch = it }
            out.clear()
            PassPcm.fromPlanes(resampled, outFrames, output.channels, output.bits, out, muted, dither, gain)
            out.flip()
            return out
        }

        val size = frames * output.channels * output.bits / 8
        val out = scratch?.takeIf { it.capacity() >= size }
            ?: ByteBuffer.allocateDirect(maxOf(size, 16_384)).order(ByteOrder.LITTLE_ENDIAN).also { scratch = it }
        out.clear()
        val wasExact = PassPcm.convert(
            input = inBuf,
            encoding = format.pcmEncoding,
            channels = channels,
            sourceBits = sourceBits,
            outBits = output.bits,
            output = out,
            muted = muted,
            gain = gain,
            dither = dither,
        )
        out.flip()
        val nowExact = wasExact && gain >= 0.9999f
        if (nowExact != exact) {
            exact = nowExact
            pass.playing(output, sourceBits, source, exact, resampledFrom = null)
        }
        return out
    }

    private fun ensurePlanes(channels: Int, frames: Int) {
        if (planes.size != channels || planes[0].size < frames) {
            planes = Array(channels) { FloatArray(frames + frames / 4) }
        }
    }

    private fun ensureResampled(channels: Int, frames: Int) {
        if (resampled.size != channels || resampled[0].size < frames) {
            resampled = Array(channels) { FloatArray(frames + frames / 4) }
        }
    }

    override fun getCurrentPositionUs(sourceEnded: Boolean): Long {
        val output = transport ?: return AudioSink.CURRENT_POSITION_NOT_SET
        if (startUs == C.TIME_UNSET) return AudioSink.CURRENT_POSITION_NOT_SET
        val played = runCatching { output.playedFrames() }.getOrDefault(writtenFrames)
        return startUs + framesToUs(minOf(played, writtenFrames), output.sampleRate)
    }

    override fun playToEndOfStream() {
        draining = true
        val output = transport ?: return
        pending?.let { out ->
            if (out.hasRemaining()) {
                writtenFrames += output.write(out) / (output.channels * output.bits / 8)
            }
            if (!out.hasRemaining()) {
                pendingSource?.let { it.position(it.limit()) }
                pending = null
                pendingSource = null
            }
        }
        if (playing && !transportPlaying && writtenFrames > 0) startPlaying(output)
    }

    override fun isEnded(): Boolean {
        if (!draining || pending != null) return false
        val output = transport ?: return true
        return runCatching { output.playedFrames() >= writtenFrames }.getOrDefault(true)
    }

    override fun hasPendingData(): Boolean {
        val output = transport ?: return false
        return runCatching { output.playedFrames() < writtenFrames }.getOrDefault(false)
    }

    override fun play() {
        playing = true
        transport?.let { if (writtenFrames > 0 && !transportPlaying) startPlaying(it) }
    }

    override fun pause() {
        playing = false
        if (transportPlaying) runCatching { transport?.pause() }
        transportPlaying = false
    }

    override fun flush() {
        runCatching { transport?.flush() }
        resampler?.reset()
        transportPlaying = false
        startUs = C.TIME_UNSET
        writtenFrames = 0
        queuedFrames = 0
        pending = null
        pendingSource = null
        draining = false
    }

    override fun reset() {
        flush()
        closeTransport()
        input = null
        source = null
    }

    override fun release() = reset()

    private fun closeTransport() {
        resampler = null
        val open = transport ?: return
        transport = null
        transportPlaying = false
        runCatching { open.release() }
        pass.release(this)
    }

    override fun setVolume(volume: Float) {
        muted = volume <= 0.0001f
    }

    override fun setListener(listener: AudioSink.Listener) {
        this.listener = listener
    }

    override fun supportsFormat(format: Format): Boolean = getFormatSupport(format) == AudioSink.SINK_FORMAT_SUPPORTED_DIRECTLY

    override fun getFormatSupport(format: Format): Int =
        if (format.pcmEncoding in PassPcm.Encodings) AudioSink.SINK_FORMAT_SUPPORTED_DIRECTLY else AudioSink.SINK_FORMAT_UNSUPPORTED

    override fun handleDiscontinuity() = Unit
    override fun setPlaybackParameters(playbackParameters: PlaybackParameters) = Unit
    override fun getPlaybackParameters(): PlaybackParameters = PlaybackParameters.DEFAULT
    override fun setSkipSilenceEnabled(skipSilenceEnabled: Boolean) {
        skipSilence = skipSilenceEnabled
    }
    override fun getSkipSilenceEnabled(): Boolean = skipSilence
    override fun setAudioAttributes(audioAttributes: AudioAttributes) {
        attributes = audioAttributes
    }
    override fun getAudioAttributes(): AudioAttributes = attributes
    override fun setAudioSessionId(audioSessionId: Int) = Unit
    override fun setAuxEffectInfo(auxEffectInfo: AuxEffectInfo) = Unit
    override fun getAudioTrackBufferSizeUs(): Long =
        transport?.let { t -> framesToUs(t.capacityFrames, t.sampleRate) } ?: C.TIME_UNSET
    override fun enableTunnelingV21() = Unit
    override fun disableTunneling() = Unit

    private fun framesToUs(frames: Long, rate: Int): Long = frames * 1_000_000L / rate
}
