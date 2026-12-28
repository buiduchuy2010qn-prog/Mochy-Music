package com.mochyy.mochymusic.eq.audio

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.UnstableApi
import com.mochyy.mochymusic.eq.AudioFxService
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tanh

/**
 * Loudness stage parameters:
 * - [enabled] + [boostDb] + [compression]: stereo-linked dynamic compressor and makeup boost.
 * - [adaptive] + [adaptiveStrength]: ISO 226 equal-loudness contour compensation that gently lifts
 *   bass and treble when listening at low system/player volume so music stays full at night.
 */
data class LoudnessParams(
    val enabled: Boolean = false,
    val boostDb: Float = 4f,
    val compression: Float = 0.3f,
    val adaptive: Boolean = false,
    val adaptiveStrength: Float = 0.65f,
)

/**
 * Studio Loudness processor:
 * 1. Optional ISO 226 Adaptive Equal-Loudness shelving (85 Hz low-shelf + 9.5 kHz high-shelf)
 *    driven smoothly by [AudioFxService.playbackVolume].
 * 2. Stereo-linked compressor + boost.
 * 3. 4× oversampled True-Peak limiter ([TruePeakDetector]) under -0.5 dBTP with soft knee,
 *    running last in Audio FX so it catches EQ, Vocal, Reverb, and Adaptive bass peaks cleanly.
 * 4. Raised-cosine [SoftBypassRamp] for clickless live toggling.
 */
@UnstableApi
@Suppress("DEPRECATION")
class LoudnessAudioProcessor(private val service: AudioFxService) : AudioProcessor {

    private var pendingFormat = AudioProcessor.AudioFormat.NOT_SET
    private var sampleRate = 0
    private var channels = 0

    private var buffer: ByteBuffer = EMPTY_BUFFER
    private var outputBuffer: ByteBuffer = EMPTY_BUFFER
    private var inputEnded = false

    private val compBypass = SoftBypassRamp(ToggleSeconds)
    private val adaptiveBypass = SoftBypassRamp(ToggleSeconds)
    private val truePeak = TruePeakDetector()

    private var envelope = 0f
    private var gain = 1f
    private var limiterGain = 1f
    private var attack = 0f
    private var release = 0f
    private var limiterRelease = 0f

    // Adaptive Equal-Loudness (ISO 226) stereo shelf filters
    private val lowShelf = StereoBiquad()
    private val highShelf = StereoBiquad()
    private var smoothedVolume = 1f
    private var appliedBassDb = Double.NaN
    private var appliedTrebleDb = Double.NaN

    override fun configure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
        if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT || inputAudioFormat.channelCount !in 1..2) {
            pendingFormat = AudioProcessor.AudioFormat.NOT_SET
            return AudioProcessor.AudioFormat.NOT_SET
        }
        pendingFormat = inputAudioFormat
        return inputAudioFormat
    }

    override fun isActive(): Boolean = pendingFormat != AudioProcessor.AudioFormat.NOT_SET

    override fun queueInput(inputBuffer: ByteBuffer) {
        val bytes = inputBuffer.remaining()
        if (bytes == 0) return
        if (channels == 0 || sampleRate <= 0) {
            inputBuffer.position(inputBuffer.limit())
            return
        }
        val params = service.loudness
        val out = replaceOutputBuffer(bytes)
        if (compBypass.isSettledOff(params.enabled) && adaptiveBypass.isSettledOff(params.adaptive)) {
            service.loudnessReductionDb = 0f
            service.adaptiveBassBoostDb = 0f
            out.put(inputBuffer)
            out.flip()
            return
        }

        val compression = params.compression.coerceIn(0f, 1f)
        val threshold = -10f - 24f * compression
        val slope = 1f - 1f / (1f + 3f * compression)
        val makeup = -threshold * slope * 0.5f * (if (compression > 0f) 1f else 0f)
        val boost = params.boostDb.coerceIn(0f, 12f)
        val adaptiveStrength = params.adaptiveStrength.coerceIn(0f, 1f)

        val frames = bytes / (2 * channels)
        val scale = 1f / 32768f
        var deepest = 1f
        var mostReduction = 0f
        var f = 0
        while (f < frames) {
            val block = minOf(Block, frames - f)

            // Smoothly track playback volume for ISO 226 equal-loudness shelves
            val targetVol = service.playbackVolume.coerceIn(0f, 1f)
            smoothedVolume += (targetVol - smoothedVolume) * VolumeSmoothCoeff
            val bassDb = adaptiveBassDb(smoothedVolume, adaptiveStrength)
            val trebleDb = adaptiveTrebleDb(smoothedVolume, adaptiveStrength)
            updateAdaptiveShelves(bassDb, trebleDb)

            // Compressor target gain for this block
            val levelDb = 20f * log10(max(envelope, 1e-6f))
            val reduction = if (params.enabled && compression > 0f && levelDb > threshold) (threshold - levelDb) * slope else 0f
            if (reduction < mostReduction) mostReduction = reduction
            val targetGain = if (params.enabled) 10f.pow((boost + makeup + reduction) / 20f) else 1f
            val gainStep = (targetGain - gain) / block

            for (b in 0 until block) {
                val inL = inputBuffer.getShort() * scale
                val inR = if (channels == 2) inputBuffer.getShort() * scale else inL

                val compMix = compBypass.next(params.enabled)
                val adaptMix = adaptiveBypass.next(params.adaptive)

                // Stage 1: ISO 226 Adaptive Equal-Loudness shelving (when enabled)
                var baseL = inL
                var baseR = inR
                if (adaptMix > 0f && (appliedBassDb > 0.05 || appliedTrebleDb > 0.05)) {
                    lowShelf.process(inL.toDouble(), inR.toDouble())
                    highShelf.process(lowShelf.outL, lowShelf.outR)
                    baseL = inL + (highShelf.outL.toFloat() - inL) * adaptMix
                    baseR = inR + (highShelf.outR.toFloat() - inR) * adaptMix
                }

                // Stage 2: Compressor + Makeup + Boost
                val peakIn = max(abs(baseL), abs(baseR))
                envelope = if (peakIn > envelope) envelope + (peakIn - envelope) * attack
                else envelope + (peakIn - envelope) * release
                gain += gainStep

                var l = baseL + (baseL * gain - baseL) * compMix
                var r = baseR + (baseR * gain - baseR) * compMix

                // Stage 3: 4× True-Peak Limiter (-0.5 dBTP ceiling) catches both compressor & adaptive bass peaks
                val tpOut = truePeak.processStereo(l, r) * limiterGain
                limiterGain = if (tpOut > Ceiling) limiterGain * Ceiling / tpOut
                else limiterGain + (1f - limiterGain) * limiterRelease
                if (limiterGain < deepest) deepest = limiterGain
                l *= limiterGain
                r *= limiterGain

                out.putShort(toPcm(l))
                if (channels == 2) out.putShort(toPcm(r))
            }
            f += block
        }

        val activeMeter = max(compBypass.gain, adaptiveBypass.gain)
        service.loudnessReductionDb = (mostReduction + 20f * log10(max(deepest, 1e-6f))) * activeMeter
        service.adaptiveBassBoostDb = (adaptiveBassDb(smoothedVolume, adaptiveStrength) * adaptiveBypass.gain).toFloat()
        out.flip()
    }

    private fun updateAdaptiveShelves(bassDb: Double, trebleDb: Double) {
        if (appliedBassDb.isNaN() || abs(bassDb - appliedBassDb) >= MinShelfStepDb) {
            lowShelf.setLowShelf(sampleRate, AdaptiveBassHz, ShelfQ, bassDb)
            appliedBassDb = bassDb
        }
        if (appliedTrebleDb.isNaN() || abs(trebleDb - appliedTrebleDb) >= MinShelfStepDb) {
            highShelf.setHighShelf(sampleRate, AdaptiveTrebleHz, ShelfQ, trebleDb)
            appliedTrebleDb = trebleDb
        }
    }

    private fun replaceOutputBuffer(size: Int): ByteBuffer {
        if (buffer.capacity() < size) {
            buffer = ByteBuffer.allocateDirect(size).order(ByteOrder.nativeOrder())
        } else {
            buffer.clear()
        }
        outputBuffer = buffer
        return buffer
    }

    override fun queueEndOfStream() {
        inputEnded = true
    }

    override fun getOutput(): ByteBuffer {
        val out = outputBuffer
        outputBuffer = EMPTY_BUFFER
        return out
    }

    override fun isEnded(): Boolean = inputEnded && outputBuffer === EMPTY_BUFFER

    @Deprecated("Deprecated in Java")
    override fun flush() {
        outputBuffer = EMPTY_BUFFER
        inputEnded = false
        val format = pendingFormat
        if (format != AudioProcessor.AudioFormat.NOT_SET) {
            sampleRate = format.sampleRate
            channels = format.channelCount
            attack = 1f - exp(-1f / (0.008f * sampleRate))
            release = 1f - exp(-1f / (0.18f * sampleRate))
            limiterRelease = 1f - exp(-1f / (0.08f * sampleRate))
            compBypass.configure(sampleRate)
            adaptiveBypass.configure(sampleRate)
            truePeak.configure(channels)
        }
        val params = service.loudness
        compBypass.snap(params.enabled)
        adaptiveBypass.snap(params.adaptive)
        truePeak.reset()
        lowShelf.reset()
        highShelf.reset()
        smoothedVolume = service.playbackVolume.coerceIn(0f, 1f)
        appliedBassDb = Double.NaN
        appliedTrebleDb = Double.NaN
        envelope = 0f
        limiterGain = 1f
        gain = if (params.enabled) 10f.pow(params.boostDb.coerceIn(0f, 12f) / 20f) else 1f
    }

    override fun reset() {
        flush()
        pendingFormat = AudioProcessor.AudioFormat.NOT_SET
        sampleRate = 0
        channels = 0
    }

    /** Zero-allocation stereo Direct Form II transposed shelving biquad in double precision. */
    private class StereoBiquad {
        private var b0 = 1.0
        private var b1 = 0.0
        private var b2 = 0.0
        private var a1 = 0.0
        private var a2 = 0.0
        private var z1L = 0.0
        private var z2L = 0.0
        private var z1R = 0.0
        private var z2R = 0.0
        var outL = 0.0
            private set
        var outR = 0.0
            private set

        fun setLowShelf(sampleRate: Int, hz: Double, q: Double, gainDb: Double) {
            if (abs(gainDb) < 0.02) {
                unity()
                return
            }
            val f = hz.coerceIn(20.0, sampleRate * 0.45)
            val a = 10.0.pow(gainDb / 40.0)
            val w0 = 2.0 * PI * f / sampleRate
            val cosW = cos(w0)
            val alpha = sin(w0) / (2.0 * q)
            val twoSqrtAAlpha = 2.0 * sqrt(a) * alpha
            val a0 = (a + 1.0) + (a - 1.0) * cosW + twoSqrtAAlpha
            b0 = (a * ((a + 1.0) - (a - 1.0) * cosW + twoSqrtAAlpha)) / a0
            b1 = (2.0 * a * ((a - 1.0) - (a + 1.0) * cosW)) / a0
            b2 = (a * ((a + 1.0) - (a - 1.0) * cosW - twoSqrtAAlpha)) / a0
            a1 = (-2.0 * ((a - 1.0) + (a + 1.0) * cosW)) / a0
            a2 = ((a + 1.0) + (a - 1.0) * cosW - twoSqrtAAlpha) / a0
        }

        fun setHighShelf(sampleRate: Int, hz: Double, q: Double, gainDb: Double) {
            if (abs(gainDb) < 0.02) {
                unity()
                return
            }
            val f = hz.coerceIn(20.0, sampleRate * 0.45)
            val a = 10.0.pow(gainDb / 40.0)
            val w0 = 2.0 * PI * f / sampleRate
            val cosW = cos(w0)
            val alpha = sin(w0) / (2.0 * q)
            val twoSqrtAAlpha = 2.0 * sqrt(a) * alpha
            val a0 = (a + 1.0) - (a - 1.0) * cosW + twoSqrtAAlpha
            b0 = (a * ((a + 1.0) + (a - 1.0) * cosW + twoSqrtAAlpha)) / a0
            b1 = (-2.0 * a * ((a - 1.0) + (a + 1.0) * cosW)) / a0
            b2 = (a * ((a + 1.0) + (a - 1.0) * cosW - twoSqrtAAlpha)) / a0
            a1 = (2.0 * ((a - 1.0) - (a + 1.0) * cosW)) / a0
            a2 = ((a + 1.0) - (a - 1.0) * cosW - twoSqrtAAlpha) / a0
        }

        fun process(l: Double, r: Double) {
            val yL = b0 * l + z1L
            z1L = b1 * l - a1 * yL + z2L
            z2L = b2 * l - a2 * yL
            outL = yL

            val yR = b0 * r + z1R
            z1R = b1 * r - a1 * yR + z2R
            z2R = b2 * r - a2 * yR
            outR = yR
        }

        fun reset() {
            z1L = 0.0; z2L = 0.0; z1R = 0.0; z2R = 0.0
        }

        private fun unity() {
            b0 = 1.0; b1 = 0.0; b2 = 0.0; a1 = 0.0; a2 = 0.0
        }
    }

    companion object {
        private val EMPTY_BUFFER: ByteBuffer = ByteBuffer.allocateDirect(0).order(ByteOrder.nativeOrder())
        private const val Block = 32
        private const val ToggleSeconds = 0.15f
        private const val Ceiling = 0.944f
        private const val Knee = 0.95f

        // ISO 226 equal-loudness compensation constants
        private const val ReferenceVolume = 0.85f
        private const val MinVolumeFloor = 0.15f
        private const val MaxAdaptiveBassDb = 7.5
        private const val MaxAdaptiveTrebleDb = 3.8
        private const val AdaptiveBassHz = 85.0
        private const val AdaptiveTrebleHz = 9500.0
        private const val ShelfQ = 0.7071
        private const val VolumeSmoothCoeff = 0.12f
        private const val MinShelfStepDb = 0.08

        /** ISO 226 low-frequency compensation (dB) at [volume] (0..1) and [strength] (0..1). */
        internal fun adaptiveBassDb(volume: Float, strength: Float): Double {
            val deficiency = ((ReferenceVolume - volume.coerceIn(0f, 1f)) / (ReferenceVolume - MinVolumeFloor)).coerceIn(0f, 1f)
            return MaxAdaptiveBassDb * strength.coerceIn(0f, 1f) * deficiency.toDouble().pow(1.15)
        }

        /** ISO 226 high-frequency air compensation (dB) at [volume] (0..1) and [strength] (0..1). */
        internal fun adaptiveTrebleDb(volume: Float, strength: Float): Double {
            val deficiency = ((ReferenceVolume - volume.coerceIn(0f, 1f)) / (ReferenceVolume - MinVolumeFloor)).coerceIn(0f, 1f)
            return MaxAdaptiveTrebleDb * strength.coerceIn(0f, 1f) * deficiency.toDouble().pow(1.15)
        }

        private fun toPcm(sample: Float): Short {
            val a = abs(sample)
            val shaped = if (a <= Knee) sample else {
                (Knee + (1f - Knee) * tanh((a - Knee) / (1f - Knee))) * if (sample < 0) -1f else 1f
            }
            return (shaped * 32767f).roundToInt().coerceIn(-32768, 32767).toShort()
        }
    }
}
