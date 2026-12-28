package com.mochyy.mochymusic.eq

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import com.mochyy.mochymusic.eq.audio.CustomEqualizerAudioProcessor
import com.mochyy.mochymusic.eq.audio.DynamicVocalAudioProcessor
import com.mochyy.mochymusic.eq.audio.EightDAudioProcessor
import com.mochyy.mochymusic.eq.audio.EightDParams
import com.mochyy.mochymusic.eq.audio.LoudnessAudioProcessor
import com.mochyy.mochymusic.eq.audio.LoudnessParams
import com.mochyy.mochymusic.eq.audio.PeakLimiter
import com.mochyy.mochymusic.eq.audio.ReverbAudioProcessor
import com.mochyy.mochymusic.eq.audio.ReverbParams
import com.mochyy.mochymusic.eq.audio.SoftBypassRamp
import com.mochyy.mochymusic.eq.audio.SpatialAudioProcessor
import com.mochyy.mochymusic.eq.audio.SpatialMode
import com.mochyy.mochymusic.eq.audio.SpatialParams
import com.mochyy.mochymusic.eq.audio.TruePeakDetector
import com.mochyy.mochymusic.eq.audio.VocalParams
import com.mochyy.mochymusic.eq.data.FilterType
import com.mochyy.mochymusic.eq.data.ParametricEQ
import com.mochyy.mochymusic.eq.data.ParametricEQBand
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.sin

/** Audio Lab's processors on synthetic signals: they must do what they say and never click. */
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Suppress("DEPRECATION")
class AudioLabDspTest {

    private val rate = 44_100

    private fun stereo(frames: Int, gen: (Int) -> Pair<Double, Double>): ShortArray =
        ShortArray(frames * 2).also { out ->
            for (f in 0 until frames) {
                val (l, r) = gen(f)
                out[f * 2] = (l * 32767).toInt().coerceIn(-32768, 32767).toShort()
                out[f * 2 + 1] = (r * 32767).toInt().coerceIn(-32768, 32767).toShort()
            }
        }

    private fun sine(hz: Double, amp: Double, frames: Int) = stereo(frames) { f ->
        val v = amp * sin(2 * PI * hz * f / rate)
        v to v
    }

    /** runs [input] through [p] in 1024-frame buffers, as the sink would */
    private fun run(p: AudioProcessor, input: ShortArray, channels: Int = 2, outChannels: Int = channels, between: (Int) -> Unit = {}): ShortArray {
        val out = ArrayList<Short>(input.size)
        val block = 1024 * channels
        var i = 0
        var n = 0
        while (i < input.size) {
            between(n++)
            val len = minOf(block, input.size - i)
            val buf = ByteBuffer.allocateDirect(len * 2).order(ByteOrder.nativeOrder())
            for (k in 0 until len) buf.putShort(input[i + k])
            buf.flip()
            p.queueInput(buf)
            val o = p.output
            while (o.hasRemaining()) out += o.short
            i += len
        }
        assertEquals(input.size / channels * outChannels, out.size)
        return out.toShortArray()
    }

    private fun configure(p: AudioProcessor, channels: Int = 2): AudioProcessor.AudioFormat {
        val format = p.configure(AudioProcessor.AudioFormat(rate, channels, C.ENCODING_PCM_16BIT))
        p.flush()
        return format
    }

    private fun rmsDb(s: ShortArray, from: Int = s.size / 2, to: Int = s.size): Double {
        var sum = 0.0
        for (i in from until to) sum += (s[i] / 32768.0).let { it * it }
        return 10 * log10(sum / (to - from))
    }

    private fun maxStep(s: ShortArray, channel: Int = 0): Int {
        var m = 0
        for (i in (2 + channel) until s.size step 2) m = maxOf(m, abs(s[i] - s[i - 2]))
        return m
    }

    @Test
    fun `equalizer is a plain copy until it's given a curve, end included`() {
        val eq = CustomEqualizerAudioProcessor()
        configure(eq)
        val input = sine(440.0, 0.3, rate / 2)
        val out = run(eq, input)
        // the limiter holds the last few milliseconds until the song ends
        eq.queueEndOfStream()
        assertTrue(!eq.isEnded)
        eq.queueInput(ByteBuffer.allocateDirect(0))
        val tail = eq.output
        val all = out + ShortArray(tail.remaining() / 2) { tail.short }
        assertTrue(eq.isEnded)
        val late = all.size - input.size
        assertTrue("$late samples late", late in 2..(rate / 100 * 2))
        assertArrayEquals(input, all.copyOfRange(late, all.size))
    }

    @Test
    fun `a boost that would clip is caught by the limiter, louder and still round`() {
        val eq = CustomEqualizerAudioProcessor()
        configure(eq)
        eq.applyProfile(ParametricEQ(0.0, listOf(ParametricEQBand(60.0, 9.0, 1.0, FilterType.PK))))
        val input = sine(60.0, 0.9, rate * 2)
        val out = run(eq, input)
        assertTrue(rmsDb(out) > rmsDb(input))
        // clipped flat, most of each cycle would sit at full scale; limited, only the crests touch it
        val atFullScale = (out.size / 2 until out.size).count { abs(out[it].toInt()) >= 32767 }
        assertTrue("$atFullScale samples at full scale", atFullScale < out.size / 2 / 50)
    }

    @Test
    fun `a peak boosts its frequency by its gain and leaves others alone`() {
        val eq = CustomEqualizerAudioProcessor()
        configure(eq)
        eq.applyProfile(ParametricEQ(0.0, listOf(ParametricEQBand(1000.0, 6.0, 1.0, FilterType.PK))))
        val atPeak = sine(1000.0, 0.1, rate)
        val far = sine(60.0, 0.1, rate)
        assertEquals(6.0, rmsDb(run(eq, atPeak)) - rmsDb(atPeak), 0.3)
        assertEquals(0.0, rmsDb(run(eq, far)) - rmsDb(far), 0.3)
    }

    @Test
    fun `changing the curve mid-song doesn't click`() {
        val eq = CustomEqualizerAudioProcessor()
        configure(eq)
        val input = sine(200.0, 0.5, rate * 2)
        val plain = maxStep(input)
        var gain = 0.0
        val out = run(eq, input) { block ->
            // a drag: a new design every buffer, then switched off and on
            if (block % 2 == 0) {
                gain = if (gain >= 12) -12.0 else gain + 3
                eq.applyProfile(ParametricEQ(0.0, listOf(ParametricEQBand(200.0, gain, 1.4, FilterType.PK))))
            }
            if (block == 40) eq.disable()
            if (block == 50) eq.applyProfile(ParametricEQ(-3.0, listOf(ParametricEQBand(200.0, 9.0, 1.4, FilterType.PK))))
        }
        // a 200 Hz sine moves at most ~plain per sample; boosted up to 4x, a click would be far more
        assertTrue("step ${maxStep(out)} vs plain $plain", maxStep(out) < plain * 4.5)
    }

    @Test
    fun `reverb leaves a tail that dies away, and is off by default`() {
        val fx = AudioFxService()
        val reverb = ReverbAudioProcessor(fx)
        configure(reverb)
        val burst = stereo(rate * 2) { f ->
            val v = if (f < 2000) 0.5 * sin(2 * PI * 300.0 * f / rate) else 0.0
            v to v
        }
        assertArrayEquals(burst, run(reverb, burst))

        fx.reverb = ReverbParams(enabled = true, mix = 1f, roomSize = 0.8f, wet = 0.8f)
        reverb.flush()
        val out = run(reverb, burst)
        // interleaved stereo: sample index = seconds * rate * 2
        val tail = rmsDb(out, from = rate / 4 * 2, to = rate * 3 / 4 * 2)
        val late = rmsDb(out, from = rate * 7 / 4 * 2, to = rate * 2 * 2)
        assertTrue("tail $tail dB after the burst", tail > -60)
        assertTrue("dies away: late $late < tail $tail", late < tail)
    }

    @Test
    fun `8D panning bypasses unsupported formats and smooths live enable changes`() {
        val fx = AudioFxService()
        val processor = EightDAudioProcessor(fx)
        configure(processor)
        val input = sine(440.0, 0.4, rate)
        assertArrayEquals(input, run(processor, input))

        fx.eightD = EightDParams(enabled = true, rotationSpeedHz = 0.15f, depth = 0.85f)
        val output = run(processor, input)
        assertTrue("enabled panning changes the signal", !input.contentEquals(output))
        assertTrue("fade-in remains smooth", maxStep(output) < maxStep(input) * 3)

        val mono = EightDAudioProcessor(AudioFxService())
        assertEquals(AudioProcessor.AudioFormat.NOT_SET, configure(mono, channels = 1))
        assertEquals(
            AudioProcessor.AudioFormat.NOT_SET,
            mono.configure(AudioProcessor.AudioFormat(rate, 2, C.ENCODING_PCM_FLOAT)),
        )
    }

    @Test
    fun `loudness gets quiet music louder and loud music never past the ceiling`() {
        val fx = AudioFxService()
        val loud = LoudnessAudioProcessor(fx)
        fx.loudness = LoudnessParams(enabled = true, boostDb = 12f, compression = 0.5f)
        configure(loud)
        val hot = sine(500.0, 0.98, rate)
        val out = run(loud, hot)
        val peak = out.drop(out.size / 4).maxOf { abs(it.toInt()) } / 32768.0
        assertTrue("peak $peak", peak <= 0.97)

        loud.flush()
        val quiet = sine(500.0, 0.01, rate)
        assertTrue(rmsDb(run(loud, quiet)) > rmsDb(quiet) + 6)
    }

    @Test
    fun `crossfeed lets each ear hear the other side, softly`() {
        val fx = AudioFxService()
        val spatial = SpatialAudioProcessor(fx)
        fx.spatial = SpatialParams(enabled = true, mode = SpatialMode.Crossfeed)
        configure(spatial)
        val leftOnly = stereo(rate) { f -> 0.3 * sin(2 * PI * 200.0 * f / rate) to 0.0 }
        val out = run(spatial, leftOnly)
        val right = ShortArray(out.size / 2) { out[it * 2 + 1] }
        val left = ShortArray(out.size / 2) { out[it * 2] }
        val bleed = rmsDb(left) - rmsDb(right)
        assertTrue("the right ear hears it ($bleed dB down)", bleed in 2.0..15.0)
    }

    @Test
    fun `virtual speakers keep the level sane`() {
        val fx = AudioFxService()
        val spatial = SpatialAudioProcessor(fx)
        fx.spatial = SpatialParams(enabled = true, mode = SpatialMode.Speakers, speakerAngle = 30f)
        configure(spatial)
        val input = sine(1000.0, 0.3, rate)
        val diff = rmsDb(run(spatial, input)) - rmsDb(input)
        assertTrue("level change $diff dB", abs(diff) < 6)
    }

    @Test
    fun `surround is rendered to two ears only when asked`() {
        val fx = AudioFxService()
        val off = SpatialAudioProcessor(fx)
        assertEquals(AudioProcessor.AudioFormat.NOT_SET, configure(off, channels = 6))

        fx.spatial = SpatialParams(surround = true)
        val on = SpatialAudioProcessor(fx)
        val format = configure(on, channels = 6)
        assertEquals(2, format.channelCount)
        val six = ShortArray(rate * 6) { i -> if (i % 6 == 2) (8000 * sin(2 * PI * 440.0 * (i / 6) / rate)).toInt().toShort() else 0 }
        val out = run(on, six, channels = 6, outChannels = 2)
        // the centre channel arrives in both ears, equally
        val left = ShortArray(out.size / 2) { out[it * 2] }
        val right = ShortArray(out.size / 2) { out[it * 2 + 1] }
        assertEquals(rmsDb(left), rmsDb(right), 0.5)
        assertTrue(rmsDb(left) > -40)
    }

    @Test
    fun `ReplayGain comes from the file's Vorbis comments, track or album, never past the peak`() {
        // as Monochrome's FLAC of Eastside carries them, plus album tags to tell apart
        val tags = com.mochyy.mochymusic.eq.audio.ReplayGainTags()
        tags.update(
            listOf(
                "REPLAYGAIN_TRACK_GAIN" to "-8.89 dB",
                "REPLAYGAIN_TRACK_PEAK" to "1.0",
                "REPLAYGAIN_ALBUM_GAIN" to "-6.00 dB",
                "replaygain_album_peak" to "0.5",
            )
        )
        assertTrue(tags.present)
        val track = com.mochyy.mochymusic.eq.audio.ReplayGainParams(com.mochyy.mochymusic.eq.audio.ReplayGainMode.Track, preampDb = 3f)
        // -8.89 + 3 = -5.89 dB
        assertEquals(0.5075f, tags.linear(track, normalize = true), 0.002f)
        // album: -6 + 3 = -3 dB is 0.708, but its peak of 0.5 allows at most 2x, so -3 dB stands
        val album = track.copy(mode = com.mochyy.mochymusic.eq.audio.ReplayGainMode.Album)
        assertEquals(0.708f, tags.linear(album, normalize = true), 0.002f)
        // a big preamp can't push past full scale on a 1.0 peak
        assertEquals(1f, tags.linear(track.copy(preampDb = 20f), normalize = true), 0.0001f)
        // "Even out songs" off: nothing
        assertEquals(1f, tags.linear(track, normalize = false), 0.0001f)
        // a song without tags clears the last one's
        tags.update(emptyList<Pair<String, String>>())
        assertEquals(1f, tags.linear(track, normalize = true), 0.0001f)
    }

    @Test
    fun `mono gives both ears the whole mix`() {
        val fx = AudioFxService()
        fx.spatial = SpatialParams(mono = true)
        val spatial = SpatialAudioProcessor(fx)
        configure(spatial)
        val leftOnly = stereo(rate / 2) { f -> 0.4 * sin(2 * PI * 300.0 * f / rate) to 0.0 }
        val out = run(spatial, leftOnly)
        for (i in out.size / 2 until out.size step 2) assertEquals(out[i].toInt(), out[i + 1].toInt())
        assertEquals(rmsDb(leftOnly) - 6.02 + 3.01, rmsDb(out), 0.5)
    }

    @Test
    fun `surround LFE channel attenuates high frequencies above 120 Hz`() {
        val fx = AudioFxService()
        fx.spatial = SpatialParams(surround = true)

        fun lfeSignal(hz: Double) = ShortArray(rate * 6) { i ->
            if (i % 6 == 3) (12_000 * sin(2 * PI * hz * (i / 6) / rate)).toInt().toShort() else 0
        }

        val lowProc = SpatialAudioProcessor(fx).also { configure(it, channels = 6) }
        val out50 = run(lowProc, lfeSignal(50.0), channels = 6, outChannels = 2)

        val highProc = SpatialAudioProcessor(fx).also { configure(it, channels = 6) }
        val out1000 = run(highProc, lfeSignal(1000.0), channels = 6, outChannels = 2)

        assertTrue(
            "LFE 50 Hz (${rmsDb(out50)} dB) should sit well above attenuated 1000 Hz (${rmsDb(out1000)} dB)",
            rmsDb(out50) > rmsDb(out1000) + 12.0,
        )
    }

    @Test
    fun `virtual speakers at 192 kHz stay clean without overflowing delay line`() {
        val fx = AudioFxService()
        fx.spatial = SpatialParams(enabled = true, mode = SpatialMode.Speakers, speakerAngle = 90f)
        val spatial = SpatialAudioProcessor(fx)
        spatial.configure(AudioProcessor.AudioFormat(192_000, 2, C.ENCODING_PCM_16BIT))
        spatial.flush()

        val input = stereo(4_096) { f ->
            val v = 0.3 * sin(2 * PI * 1000.0 * f / 192_000)
            v to v
        }
        val out = run(spatial, input)
        assertTrue("192 kHz speaker output went unexpectedly quiet: ${rmsDb(out)} dB", rmsDb(out) > -30.0)
        assertTrue("192 kHz speaker output clipped", out.maxOf { abs(it.toInt()) } < 32_767)
    }

    @Test
    fun `true-peak detector catches inter-sample peaks and PeakLimiter tames them below 0 dBTP`() {
        // Nyquist/4 pattern [+0.92, +0.92, -0.92, -0.92]: sample peak = 0.92, true inter-sample peak ~ 1.30 (+2.3 dBTP)
        val detector = TruePeakDetector().apply { configure(2) }
        val frames = 1024
        val hot = DoubleArray(frames * 2) { idx ->
            val f = idx / 2
            if ((f % 4) < 2) 0.92 else -0.92
        }
        var rawTp = 0.0
        for (f in 0 until frames) {
            val tp = detector.processFrame(hot, f * 2)
            if (f > 24 && tp > rawTp) rawTp = tp
        }
        assertTrue("Expected true peak > 1.20 (+1.6 dBTP), got $rawTp", rawTp > 1.20)

        // Feed the same inter-sample-hot signal through PeakLimiter and verify steady-state true peak stays <= 0.985
        val limiter = PeakLimiter().apply { configure(rate, 2) }
        val processed = hot.copyOf()
        limiter.process(processed, frames)
        val postDetector = TruePeakDetector().apply { configure(2) }
        var limitedTp = 0.0
        for (f in 0 until frames) {
            val tp = postDetector.processFrame(processed, f * 2)
            if (f > limiter.latencyFrames + 64 && tp > limitedTp) limitedTp = tp
        }
        assertTrue("Expected limited true peak <= 0.985 (< 0 dBTP), got $limitedTp", limitedTp <= 0.985)
    }

    @Test
    fun `soft bypass ramp transitions smoothly with zero step discontinuity`() {
        val ramp = SoftBypassRamp(durationSeconds = 0.05f).apply {
            configure(rate)
            snap(false)
        }
        assertTrue(ramp.isSettledOff(false))
        var prev = 0f
        var maxDelta = 0f
        val totalFrames = (rate * 0.06).toInt()
        repeat(totalFrames) {
            val g = ramp.next(true)
            maxDelta = maxOf(maxDelta, abs(g - prev))
            prev = g
        }
        assertEquals(1f, prev, 1e-4f)
        assertTrue("Cosine ramp max step should stay smooth (< 0.002), got $maxDelta", maxDelta < 0.002f)
    }

    @Test
    fun `FDN-8 reverb produces wide stereo decorrelated decay and stays stable at 192 kHz`() {
        val fx = AudioFxService()
        fx.reverb = ReverbParams(enabled = true, mix = 1f, roomSize = 0.75f, damping = 0.4f, wet = 0.75f, width = 1f)
        val reverb = ReverbAudioProcessor(fx)
        configure(reverb)

        // Mono centered impulse burst should bloom into decorrelated stereo L != R in the tail
        val burst = stereo(rate * 2) { f ->
            val v = if (f < 1500) 0.5 * sin(2 * PI * 600.0 * f / rate) else 0.0
            v to v
        }
        val out = run(reverb, burst)
        var diffEnergy = 0.0
        for (i in (rate / 4 * 2) until (rate * 2) step 2) {
            val d = (out[i] - out[i + 1]) / 32768.0
            diffEnergy += d * d
        }
        assertTrue("FDN-8 stereo tail should have non-zero L/R decorrelation", diffEnergy > 1e-3)

        // Stability at 192 kHz with high roomSize
        val hiRateReverb = ReverbAudioProcessor(fx)
        hiRateReverb.configure(AudioProcessor.AudioFormat(192_000, 2, C.ENCODING_PCM_16BIT))
        hiRateReverb.flush()
        val hiInput = stereo(8192) { f ->
            val v = if (f < 2048) 0.4 * sin(2 * PI * 440.0 * f / 192_000) else 0.0
            v to v
        }
        val hiOut = run(hiRateReverb, hiInput)
        assertTrue("192 kHz FDN-8 should remain bounded", hiOut.maxOf { abs(it.toInt()) } < 32_767)
    }

    @Test
    fun `dynamic vocal enhancer lifts vocals, tames sibilance, leaves sub-bass untouched, and toggles clicklessly`() {
        val fx = AudioFxService()
        val vocal = DynamicVocalAudioProcessor(fx)
        configure(vocal)

        // Off by default: exact passthrough
        val dry = sine(2000.0, 0.2, rate / 2)
        assertArrayEquals(dry, run(vocal, dry))

        // Enabled: boosts 2.6 kHz centered vocal band while leaving 60 Hz sub-bass untouched
        fx.vocal = VocalParams(enabled = true, clarity = 0.85f, warmth = 0.3f, deEss = 0.9f)
        vocal.flush()
        val midTone = sine(2600.0, 0.15, rate)
        val boosted = run(vocal, midTone)
        assertTrue(
            "Expected vocal clarity lift at 2.6 kHz, got ${rmsDb(boosted) - rmsDb(midTone)} dB",
            rmsDb(boosted) > rmsDb(midTone) + 1.5,
        )

        vocal.flush()
        val subBass = sine(60.0, 0.25, rate)
        val bassOut = run(vocal, subBass)
        assertEquals(0.0, rmsDb(bassOut) - rmsDb(subBass), 0.35)

        // Sibilance guard attenuates hot 7.2 kHz peaks
        vocal.flush()
        val sibilance = sine(7200.0, 0.35, rate)
        val deEssed = run(vocal, sibilance)
        assertTrue(
            "Expected de-esser attenuation at 7.2 kHz, got ${rmsDb(deEssed) - rmsDb(sibilance)} dB",
            rmsDb(deEssed) < rmsDb(sibilance) - 1.5,
        )

        // Live toggle off mid-stream stays click-free
        vocal.flush()
        val liveInput = sine(440.0, 0.35, rate)
        val liveOut = run(vocal, liveInput) { block ->
            if (block == 10) fx.vocal = fx.vocal.copy(enabled = false)
            if (block == 25) fx.vocal = fx.vocal.copy(enabled = true)
        }
        assertTrue("Live vocal toggle should remain click-free", maxStep(liveOut) < maxStep(liveInput) * 3)
    }

    @Test
    fun `adaptive loudness compensates bass at low listening volume and stays transparent at high volume`() {
        val fx = AudioFxService()
        fx.loudness = LoudnessParams(enabled = false, adaptive = true, adaptiveStrength = 0.8f)
        val loud = LoudnessAudioProcessor(fx)

        // At 95% listening volume: transparent (0 dB boost)
        fx.playbackVolume = 0.95f
        configure(loud)
        val bass = sine(60.0, 0.2, rate)
        val highVolOut = run(loud, bass)
        assertEquals(0.0, rmsDb(highVolOut) - rmsDb(bass), 0.35)

        // At 20% listening volume: clear ISO 226 bass compensation (> +2.5 dB)
        fx.playbackVolume = 0.20f
        loud.flush()
        val lowVolOut = run(loud, bass)
        assertTrue(
            "Expected ISO 226 low-volume bass boost > +2.5 dB, got ${rmsDb(lowVolOut) - rmsDb(bass)} dB",
            rmsDb(lowVolOut) > rmsDb(bass) + 2.5,
        )
    }

    @Test
    fun `MusicService onCreate initializes playerVolume before adaptive loudness volume sync`() {
        val candidates = listOf(
            java.io.File("src/main/kotlin/com/mochyy/mochymusic/playback/MusicService.kt"),
            java.io.File("app/src/main/kotlin/com/mochyy/mochymusic/playback/MusicService.kt"),
        )
        val sourceFile = candidates.firstOrNull { it.isFile }
            ?: error("Could not locate MusicService.kt from ${java.io.File(".").absolutePath}")
        val src = sourceFile.readText()
        val onCreateStart = src.indexOf("override fun onCreate()")
        assertTrue("onCreate() not found", onCreateStart >= 0)
        val onCreateWindow = src.substring(onCreateStart, minOf(src.length, onCreateStart + 14_000))
        val playerVolumeInit = onCreateWindow.indexOf("playerVolume = MutableStateFlow(")
        val firstVolumeSync = onCreateWindow.indexOf("updateAdaptivePlaybackVolume()")
        val receiverRegister = onCreateWindow.indexOf("VOLUME_CHANGED_ACTION")
        assertTrue("playerVolume init not found in onCreate()", playerVolumeInit > 0)
        assertTrue("updateAdaptivePlaybackVolume() not found in onCreate()", firstVolumeSync > 0)
        assertTrue("VOLUME_CHANGED_ACTION receiver registration not found in onCreate()", receiverRegister > 0)
        assertTrue(
            "updateAdaptivePlaybackVolume() must run AFTER playerVolume initialization in onCreate()",
            firstVolumeSync > playerVolumeInit,
        )
        assertTrue(
            "systemVolumeReceiver registration must run AFTER playerVolume initialization in onCreate()",
            receiverRegister > playerVolumeInit,
        )

        val helperStart = src.indexOf("private fun updateAdaptivePlaybackVolume()")
        assertTrue("updateAdaptivePlaybackVolume() helper not found", helperStart >= 0)
        val helperBody = src.substring(helperStart, minOf(src.length, helperStart + 700))
        assertTrue(
            "updateAdaptivePlaybackVolume() must guard ::playerVolume.isInitialized",
            helperBody.contains("::playerVolume.isInitialized"),
        )
    }
}
