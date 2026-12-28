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
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.tanh

/** Parameters for the dynamic vocal enhancer and sibilance guard. */
data class VocalParams(
    val enabled: Boolean = false,
    /** 0..1: dynamic presence boost on centered vocals when buried under instruments */
    val clarity: Float = 0.55f,
    /** 0..1: subtle vocal body warmth around 220 Hz */
    val warmth: Float = 0.30f,
    /** 0..1: dynamic sibilance guard (de-esser around 7.2 kHz) */
    val deEss: Float = 0.50f,
)

/**
 * Studio Dynamic Vocal Enhancer:
 * - Processes the centered Mid channel (`M = 0.5 * (L + R)`) so lead vocals step forward without
 *   making wide stereo cymbals or synths harsh.
 * - Uses split-band envelope detectors (350–3500 Hz vocal band, 5–9.8 kHz sibilance band, and
 *   broadband reference) to boost buried vocals dynamically while backing off on loud choruses.
 * - Includes a dynamic de-esser at 7.2 kHz to tame harsh "s/sh/x" peaks and a raised-cosine
 *   [SoftBypassRamp] for clickless live toggling.
 */
@UnstableApi
@Suppress("DEPRECATION")
class DynamicVocalAudioProcessor(private val service: AudioFxService) : AudioProcessor {

    private var pendingFormat = AudioProcessor.AudioFormat.NOT_SET
    private var sampleRate = 0
    private var channels = 0

    private var buffer: ByteBuffer = EMPTY_BUFFER
    private var outputBuffer: ByteBuffer = EMPTY_BUFFER
    private var inputEnded = false

    private val bypass = SoftBypassRamp(ToggleSeconds)

    // Detector filters (fixed for sampleRate)
    private val vocalBand = MonoBiquad()
    private val sibilanceBand = MonoBiquad()

    // Dynamic processing filters on Mid channel
    private val warmthBell = MonoBiquad()
    private val presenceBell = MonoBiquad()
    private val deEssBell = MonoBiquad()

    // Envelope followers
    private var envBroad = 0.0
    private var envVocal = 0.0
    private var envSib = 0.0
    private var vocalAttack = 0.0
    private var vocalRelease = 0.0
    private var sibAttack = 0.0
    private var sibRelease = 0.0

    // Smoothed dynamic dB targets (recompute biquads only when changed noticeably)
    private var smoothedPresenceDb = 0.0
    private var smoothedWarmthDb = 0.0
    private var smoothedDeEssDb = 0.0
    private var appliedPresenceDb = Double.NaN
    private var appliedWarmthDb = Double.NaN
    private var appliedDeEssDb = Double.NaN
    private var stateClean = true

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
        val params = service.vocal
        val out = replaceOutputBuffer(bytes)
        if (bypass.isSettledOff(params.enabled)) {
            if (!stateClean) clearState()
            service.vocalBoostDb = 0f
            service.vocalDeEssDb = 0f
            out.put(inputBuffer)
            out.flip()
            return
        }
        stateClean = false

        val clarity = params.clarity.coerceIn(0f, 1f).toDouble()
        val warmth = params.warmth.coerceIn(0f, 1f).toDouble()
        val deEss = params.deEss.coerceIn(0f, 1f).toDouble()
        val enabled = params.enabled

        val frames = bytes / (2 * channels)
        val scale = 1.0 / 32768.0
        var f = 0
        while (f < frames) {
            val block = minOf(ControlBlock, frames - f)
            updateDynamicFilters(clarity, warmth, deEss)
            // Gentle loudness compensation trim when heavy clarity + warmth are active
            val sideDuck = 1.0 - (smoothedPresenceDb / MaxPresenceDb).coerceIn(0.0, 1.0) * 0.06 * clarity
            val trimGain = 10.0.pow((-0.22 * smoothedPresenceDb - 0.15 * smoothedWarmthDb) / 20.0)

            for (b in 0 until block) {
                val inL = inputBuffer.getShort() * scale
                val inR = if (channels == 2) inputBuffer.getShort() * scale else inL
                val mid = if (channels == 2) (inL + inR) * 0.5 else inL
                val side = if (channels == 2) (inL - inR) * 0.5 else 0.0

                // Track broadband, vocal-band, and sibilance-band envelopes on Mid channel
                val absMid = abs(mid)
                val absVoc = abs(vocalBand.process(mid))
                val absSib = abs(sibilanceBand.process(mid))
                envBroad += (absMid - envBroad) * if (absMid > envBroad) vocalAttack else vocalRelease
                envVocal += (absVoc - envVocal) * if (absVoc > envVocal) vocalAttack else vocalRelease
                envSib += (absSib - envSib) * if (absSib > envSib) sibAttack else sibRelease

                // Shape Mid channel dynamically (always run biquads so unity <-> active transitions stay phase-continuous)
                var m = warmthBell.process(mid)
                m = presenceBell.process(m)
                m = deEssBell.process(m)
                m *= trimGain

                val g = bypass.next(enabled).toDouble()
                if (channels == 2) {
                    val s = side * sideDuck
                    val procL = m + s
                    val procR = m - s
                    out.putShort(toPcm(inL + (procL - inL) * g))
                    out.putShort(toPcm(inR + (procR - inR) * g))
                } else {
                    out.putShort(toPcm(inL + (m - inL) * g))
                }
            }
            f += block
        }

        val currentGain = bypass.gain
        service.vocalBoostDb = (smoothedPresenceDb * currentGain).toFloat()
        service.vocalDeEssDb = (smoothedDeEssDb * currentGain).toFloat()
        out.flip()
    }

    private fun updateDynamicFilters(clarity: Double, warmth: Double, deEss: Double) {
        // Activity gate prevents boosting background noise floor during silence or pure sub-bass passages
        val levelGate = ((envVocal - NoiseFloor) / 0.012).coerceIn(0.0, 1.0)
        val ratio = envVocal / (envBroad + 1e-5)
        val vocalPresence = ((ratio - 0.08) / 0.22).coerceIn(0.0, 1.0)
        val activity = levelGate * vocalPresence

        // When vocal sits loud in the mix (> -12 dBFS), smoothly back off the lift so loud choruses never shout
        val loudnessDuck = if (envVocal > LoudVocalKnee) {
            (1.0 - ((envVocal - LoudVocalKnee) / 0.45).coerceIn(0.0, 0.72))
        } else {
            1.0
        }
        // Slight extra lift when instruments mask the vocal band (low vocal-to-broadband ratio)
        val maskAssist = if (ratio < 0.75) 1.0 + (0.75 - ratio) * 0.25 else 1.0

        val targetPresence = (clarity * MaxPresenceDb * activity * loudnessDuck * maskAssist).coerceIn(0.0, MaxPresenceDb)
        val targetWarmth = (warmth * MaxWarmthDb * activity * loudnessDuck).coerceIn(0.0, MaxWarmthDb)

        // Dynamic sibilance detector: activates when 5-9.8 kHz energy spikes relative to vocal body
        val sibRatioThreshold = 0.52 - 0.32 * deEss
        val targetDeEss = if (deEss > 0.01 && envSib > SibFloor && envSib > envVocal * sibRatioThreshold) {
            val excess = ((envSib - envVocal * sibRatioThreshold) / (envSib + 0.04)).coerceIn(0.0, 1.0)
            (-deEss * MaxDeEssDb * excess).coerceIn(-MaxDeEssDb, 0.0)
        } else {
            0.0
        }

        smoothedPresenceDb += (targetPresence - smoothedPresenceDb) * SmoothCoeff
        smoothedWarmthDb += (targetWarmth - smoothedWarmthDb) * SmoothCoeff
        smoothedDeEssDb += (targetDeEss - smoothedDeEssDb) * SibSmoothCoeff

        if (appliedPresenceDb.isNaN() || abs(smoothedPresenceDb - appliedPresenceDb) >= MinDbStep) {
            presenceBell.setPeak(sampleRate, PresenceHz, PresenceQ, smoothedPresenceDb)
            appliedPresenceDb = smoothedPresenceDb
        }
        if (appliedWarmthDb.isNaN() || abs(smoothedWarmthDb - appliedWarmthDb) >= MinDbStep) {
            warmthBell.setPeak(sampleRate, WarmthHz, WarmthQ, smoothedWarmthDb)
            appliedWarmthDb = smoothedWarmthDb
        }
        if (appliedDeEssDb.isNaN() || abs(smoothedDeEssDb - appliedDeEssDb) >= MinDbStep) {
            deEssBell.setPeak(sampleRate, SibilanceHz, SibilanceCutQ, smoothedDeEssDb)
            appliedDeEssDb = smoothedDeEssDb
        }
    }

    private fun configureFilters(rate: Int) {
        vocalAttack = 1.0 - exp(-1.0 / (0.008 * rate))
        vocalRelease = 1.0 - exp(-1.0 / (0.120 * rate))
        sibAttack = 1.0 - exp(-1.0 / (0.002 * rate))
        sibRelease = 1.0 - exp(-1.0 / (0.045 * rate))
        vocalBand.setBandpass(rate, VocalCenterHz, VocalDetectQ)
        sibilanceBand.setBandpass(rate, SibilanceHz, SibilanceDetectQ)
        presenceBell.setPeak(rate, PresenceHz, PresenceQ, 0.0)
        warmthBell.setPeak(rate, WarmthHz, WarmthQ, 0.0)
        deEssBell.setPeak(rate, SibilanceHz, SibilanceCutQ, 0.0)
        bypass.configure(rate)
        clearState()
    }

    private fun clearState() {
        vocalBand.reset()
        sibilanceBand.reset()
        warmthBell.reset()
        presenceBell.reset()
        deEssBell.reset()
        envBroad = 0.0
        envVocal = 0.0
        envSib = 0.0
        smoothedPresenceDb = 0.0
        smoothedWarmthDb = 0.0
        smoothedDeEssDb = 0.0
        appliedPresenceDb = Double.NaN
        appliedWarmthDb = Double.NaN
        appliedDeEssDb = Double.NaN
        stateClean = true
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
            if (format.sampleRate != sampleRate || format.channelCount != channels) {
                sampleRate = format.sampleRate
                channels = format.channelCount
                configureFilters(sampleRate)
            } else {
                clearState()
            }
        }
        bypass.snap(service.vocal.enabled)
    }

    override fun reset() {
        flush()
        pendingFormat = AudioProcessor.AudioFormat.NOT_SET
        sampleRate = 0
        channels = 0
    }

    /** Zero-allocation Direct Form II transposed biquad filter in double precision. */
    private class MonoBiquad {
        private var b0 = 1.0
        private var b1 = 0.0
        private var b2 = 0.0
        private var a1 = 0.0
        private var a2 = 0.0
        private var z1 = 0.0
        private var z2 = 0.0

        fun setBandpass(sampleRate: Int, hz: Double, q: Double) {
            val f = hz.coerceIn(20.0, sampleRate * 0.45)
            val w0 = 2.0 * PI * f / sampleRate
            val cosW = cos(w0)
            val alpha = sin(w0) / (2.0 * q)
            val a0 = 1.0 + alpha
            b0 = alpha / a0
            b1 = 0.0
            b2 = -alpha / a0
            a1 = (-2.0 * cosW) / a0
            a2 = (1.0 - alpha) / a0
        }

        fun setPeak(sampleRate: Int, hz: Double, q: Double, gainDb: Double) {
            if (abs(gainDb) < 0.01) {
                b0 = 1.0; b1 = 0.0; b2 = 0.0; a1 = 0.0; a2 = 0.0
                return
            }
            val f = hz.coerceIn(20.0, sampleRate * 0.45)
            val a = 10.0.pow(gainDb / 40.0)
            val w0 = 2.0 * PI * f / sampleRate
            val cosW = cos(w0)
            val alpha = sin(w0) / (2.0 * q)
            val a0 = 1.0 + alpha / a
            b0 = (1.0 + alpha * a) / a0
            b1 = (-2.0 * cosW) / a0
            b2 = (1.0 - alpha * a) / a0
            a1 = (-2.0 * cosW) / a0
            a2 = (1.0 - alpha / a) / a0
        }

        fun process(x: Double): Double {
            val y = b0 * x + z1
            z1 = b1 * x - a1 * y + z2
            z2 = b2 * x - a2 * y
            return y
        }

        fun reset() {
            z1 = 0.0
            z2 = 0.0
        }
    }

    companion object {
        private val EMPTY_BUFFER: ByteBuffer = ByteBuffer.allocateDirect(0).order(ByteOrder.nativeOrder())
        private const val ControlBlock = 32
        private const val ToggleSeconds = 0.12f

        private const val VocalCenterHz = 1400.0
        private const val VocalDetectQ = 0.70
        private const val PresenceHz = 2600.0
        private const val PresenceQ = 1.10
        private const val WarmthHz = 220.0
        private const val WarmthQ = 0.90
        private const val SibilanceHz = 7200.0
        private const val SibilanceDetectQ = 1.60
        private const val SibilanceCutQ = 2.20

        private const val MaxPresenceDb = 5.5
        private const val MaxWarmthDb = 2.5
        private const val MaxDeEssDb = 5.5
        private const val NoiseFloor = 0.002
        private const val SibFloor = 0.015
        private const val LoudVocalKnee = 0.28
        private const val SmoothCoeff = 0.18
        private const val SibSmoothCoeff = 0.35
        private const val MinDbStep = 0.08
        private const val Knee = 0.92

        private fun toPcm(sample: Double): Short {
            val a = abs(sample)
            val shaped = if (a <= Knee) sample else {
                (Knee + (1.0 - Knee) * tanh((a - Knee) / (1.0 - Knee))) * if (sample < 0.0) -1.0 else 1.0
            }
            return (shaped * 32767.0).roundToInt().coerceIn(-32768, 32767).toShort()
        }
    }
}
