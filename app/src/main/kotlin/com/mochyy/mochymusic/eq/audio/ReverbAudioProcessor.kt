package com.mochyy.mochymusic.eq.audio

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.UnstableApi
import com.mochyy.mochymusic.eq.AudioFxService
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.tanh

/** what the reverb plays, every value 0..1 except the two in real units */
data class ReverbParams(
    val enabled: Boolean = false,
    val mix: Float = 0.5f,
    val roomSize: Float = 0.55f,
    val damping: Float = 0.45f,
    val wet: Float = 0.6f,
    val dry: Float = 1f,
    val width: Float = 1f,
    val preDelayMs: Float = 12f,
    val lowCutHz: Float = 180f,
)

/**
 * Studio 8-channel Feedback Delay Network (FDN-8) reverb:
 * - Pre-delay and 1-pole high-pass low-cut so sub-bass stays tight and dry.
 * - Dual stereo Schroeder input diffusers so sharp transients bloom smoothly without slapback.
 * - 8 mutually prime delay lines mixed by an energy-preserving 8×8 Fast Walsh-Hadamard matrix,
 *   with Jot per-line RT60 decay gains, per-line HF absorption damping, DC blocking, and subtle
 *   quadrature LFO modulation to eliminate metallic comb resonances.
 * - Orthogonal stereo decorrelated readout and raised-cosine [SoftBypassRamp] for clickless toggling.
 */
@UnstableApi
@Suppress("DEPRECATION")
class ReverbAudioProcessor(private val service: AudioFxService) : AudioProcessor {

    private var pendingFormat = AudioProcessor.AudioFormat.NOT_SET
    private var sampleRate = 0
    private var channels = 0

    private var buffer: ByteBuffer = EMPTY_BUFFER
    private var outputBuffer: ByteBuffer = EMPTY_BUFFER
    private var inputEnded = false

    // Input conditioning: pre-delay + high-pass low-cut + 2 stereo allpass diffusers per channel
    private var preDelayL = FloatArray(1)
    private var preDelayR = FloatArray(1)
    private var preDelayIndex = 0
    private var lowCutStateL = 0f
    private var lowCutInputL = 0f
    private var lowCutStateR = 0f
    private var lowCutInputR = 0f
    private var diffusersL: Array<Allpass> = emptyArray()
    private var diffusersR: Array<Allpass> = emptyArray()

    // 8-channel FDN delay lines, absorption filters, and DC blockers
    private var fdnLines: Array<FloatArray> = emptyArray()
    private var fdnLengths = IntArray(FdnChannels)
    private var fdnPos = IntArray(FdnChannels)
    private val fdnGain = FloatArray(FdnChannels)
    private val dampState = FloatArray(FdnChannels)
    private val dcPrevIn = FloatArray(FdnChannels)
    private val dcPrevOut = FloatArray(FdnChannels)

    // Subtle quadrature LFO modulation on two FDN delay lines to break metallic standing waves
    private var lfoPhaseA = 0.0
    private var lfoPhaseB = 0.0
    private var lfoIncA = 0.0
    private var lfoIncB = 0.0
    private var modDepthSamples = 0f

    // Smooth per-buffer parameter glides + click-free raised-cosine soft bypass
    private val bypass = SoftBypassRamp(ToggleSeconds)
    private var wet1 = 0f
    private var wet2 = 0f
    private var dryGain = 1f
    private var mix = 0f
    private var roomEmpty = true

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
        if (channels == 0 || fdnLines.isEmpty()) {
            inputBuffer.position(inputBuffer.limit())
            return
        }
        val params = service.reverb
        val out = replaceOutputBuffer(bytes)
        if (bypass.isSettledOff(params.enabled)) {
            if (!roomEmpty) clearRoom()
            out.put(inputBuffer)
            out.flip()
            return
        }
        roomEmpty = false
        val frames = bytes / (2 * channels)

        // Jot per-channel RT60 decay gains: uniform exponential decay across all 8 delay lengths
        val room = params.roomSize.coerceIn(0f, 1f)
        val rt60 = MinRt60Seconds * (MaxRt60Seconds / MinRt60Seconds).pow(room.toDouble())
        for (k in 0 until FdnChannels) {
            val g = 10.0.pow(-3.0 * fdnLengths[k] / (sampleRate * rt60))
            fdnGain[k] = g.toFloat().coerceIn(0.15f, MaxFeedbackGain)
        }

        // High-frequency absorption inside each FDN feedback path (0 = bright stone, 1 = heavily damped room)
        val dampCutoff = 14_000.0 * (1200.0 / 14_000.0).pow(params.damping.coerceIn(0f, 1f).toDouble())
        val dampCoeff = exp(-2.0 * PI * dampCutoff / sampleRate).toFloat().coerceIn(0.01f, 0.94f)
        val dampOneMinus = 1f - dampCoeff
        val dcCoeff = exp(-2.0 * PI * DcBlockHz / sampleRate).toFloat()

        val delayFrames = (params.preDelayMs.coerceIn(0f, MaxPreDelayMs) / 1000f * sampleRate).roundToInt()
            .coerceIn(0, preDelayL.size - 1)
        val lowCut = exp(-2.0 * PI * params.lowCutHz.coerceIn(10f, 2000f) / sampleRate).toFloat()

        val width = params.width.coerceIn(0f, 1f)
        val wetLevel = params.wet.coerceIn(0f, 1f) * OutputNorm
        val targetWet1 = wetLevel * (width * 0.5f + 0.5f)
        val targetWet2 = wetLevel * ((1f - width) * 0.5f)
        val targetDry = params.dry.coerceIn(0f, 1f)
        val targetMix = params.mix.coerceIn(0f, 1f)

        val step = 1f / frames
        val dWet1 = (targetWet1 - wet1) * step
        val dWet2 = (targetWet2 - wet2) * step
        val dDry = (targetDry - dryGain) * step
        val dMix = (targetMix - mix) * step

        val scale = 1f / 32768f
        val preLen = preDelayL.size
        val enabled = params.enabled

        for (f in 0 until frames) {
            val inL = inputBuffer.getShort() * scale
            val inR = if (channels == 2) inputBuffer.getShort() * scale else inL

            val amount = bypass.next(enabled)
            wet1 += dWet1
            wet2 += dWet2
            dryGain += dDry
            mix += dMix

            // 1. Pre-delay + high-pass low-cut so low bass stays punchy and clean
            preDelayL[preDelayIndex] = inL
            preDelayR[preDelayIndex] = inR
            var preRead = preDelayIndex - delayFrames
            if (preRead < 0) preRead += preLen
            preDelayIndex = if (preDelayIndex + 1 == preLen) 0 else preDelayIndex + 1

            val dL = preDelayL[preRead]
            val dR = preDelayR[preRead]
            lowCutStateL = lowCut * (lowCutStateL + dL - lowCutInputL)
            lowCutInputL = dL
            lowCutStateR = lowCut * (lowCutStateR + dR - lowCutInputR)
            lowCutInputR = dR

            // 2. Stereo input diffusion
            var diffL = lowCutStateL + AntiDenormal
            var diffR = lowCutStateR + AntiDenormal
            for (ap in diffusersL) diffL = ap.process(diffL)
            for (ap in diffusersR) diffR = ap.process(diffR)

            // 3. Read all 8 FDN delay lines (with subtle quadrature modulation on lines 0 and 4)
            lfoPhaseA += lfoIncA
            if (lfoPhaseA >= TwoPi) lfoPhaseA -= TwoPi
            lfoPhaseB += lfoIncB
            if (lfoPhaseB >= TwoPi) lfoPhaseB -= TwoPi

            val s0 = readModulated(0, (sin(lfoPhaseA) * modDepthSamples).toFloat())
            val s1 = readPlain(1)
            val s2 = readPlain(2)
            val s3 = readPlain(3)
            val s4 = readModulated(4, (sin(lfoPhaseB) * modDepthSamples).toFloat())
            val s5 = readPlain(5)
            val s6 = readPlain(6)
            val s7 = readPlain(7)

            // 4. Orthogonal 8×8 Fast Walsh-Hadamard mixing matrix (H_8 / sqrt(8), 24 adds/subs)
            val a0 = s0 + s1
            val a1 = s0 - s1
            val a2 = s2 + s3
            val a3 = s2 - s3
            val a4 = s4 + s5
            val a5 = s4 - s5
            val a6 = s6 + s7
            val a7 = s6 - s7

            val b0 = a0 + a2
            val b1 = a1 + a3
            val b2 = a0 - a2
            val b3 = a1 - a3
            val b4 = a4 + a6
            val b5 = a5 + a7
            val b6 = a4 - a6
            val b7 = a5 - a7

            val m0 = (b0 + b4) * InvSqrt8
            val m1 = (b1 + b5) * InvSqrt8
            val m2 = (b2 + b6) * InvSqrt8
            val m3 = (b3 + b7) * InvSqrt8
            val m4 = (b0 - b4) * InvSqrt8
            val m5 = (b1 - b5) * InvSqrt8
            val m6 = (b2 - b6) * InvSqrt8
            val m7 = (b3 - b7) * InvSqrt8

            // 5. Per-channel RT60 gain, HF absorption damping, DC block, and stereo injection
            val injL = diffL * InputInject
            val injR = diffR * InputInject
            writeFdn(0, m0, injL, dampOneMinus, dampCoeff, dcCoeff)
            writeFdn(1, m1, injR, dampOneMinus, dampCoeff, dcCoeff)
            writeFdn(2, m2, -injL, dampOneMinus, dampCoeff, dcCoeff)
            writeFdn(3, m3, -injR, dampOneMinus, dampCoeff, dcCoeff)
            writeFdn(4, m4, injL, dampOneMinus, dampCoeff, dcCoeff)
            writeFdn(5, m5, injR, dampOneMinus, dampCoeff, dcCoeff)
            writeFdn(6, m6, -injL, dampOneMinus, dampCoeff, dcCoeff)
            writeFdn(7, m7, -injR, dampOneMinus, dampCoeff, dcCoeff)

            // 6. Orthogonal stereo decorrelated readout
            val tapL = (s0 - s1 + s2 - s3 + s4 - s5 + s6 - s7)
            val tapR = (s0 + s1 - s2 - s3 + s4 + s5 - s6 - s7)

            val g = amount * mix
            if (channels == 2) {
                val roomL = tapL * wet1 + tapR * wet2 + inL * dryGain
                val roomR = tapR * wet1 + tapL * wet2 + inR * dryGain
                out.putShort(toPcm(inL + (roomL - inL) * g))
                out.putShort(toPcm(inR + (roomR - inR) * g))
            } else {
                val room = (tapL + tapR) * 0.5f * (wet1 + wet2) + inL * dryGain
                out.putShort(toPcm(inL + (room - inL) * g))
            }
        }
        wet1 = targetWet1
        wet2 = targetWet2
        dryGain = targetDry
        mix = targetMix
        out.flip()
    }

    private fun readPlain(ch: Int): Float {
        val line = fdnLines[ch]
        val len = line.size
        var r = fdnPos[ch] - fdnLengths[ch]
        if (r < 0) r += len
        return line[r]
    }

    private fun readModulated(ch: Int, offsetSamples: Float): Float {
        val line = fdnLines[ch]
        val len = line.size
        val delay = (fdnLengths[ch] + offsetSamples).coerceIn(2f, (len - 2).toFloat())
        val whole = delay.toInt()
        val frac = delay - whole
        var p0 = fdnPos[ch] - whole
        if (p0 < 0) p0 += len
        val p1 = if (p0 == 0) len - 1 else p0 - 1
        return line[p0] + (line[p1] - line[p0]) * frac
    }

    private fun writeFdn(
        ch: Int,
        mixed: Float,
        inject: Float,
        dampOneMinus: Float,
        dampCoeff: Float,
        dcCoeff: Float,
    ) {
        val damped = dampState[ch] * dampCoeff + (mixed * fdnGain[ch]) * dampOneMinus
        dampState[ch] = damped
        val dc = damped - dcPrevIn[ch] + dcCoeff * dcPrevOut[ch]
        dcPrevIn[ch] = damped
        dcPrevOut[ch] = dc
        val line = fdnLines[ch]
        val pos = fdnPos[ch]
        line[pos] = dc + inject + AntiDenormal
        fdnPos[ch] = if (pos + 1 == line.size) 0 else pos + 1
    }

    private fun clearRoom() {
        diffusersL.forEach { it.clear() }
        diffusersR.forEach { it.clear() }
        fdnLines.forEach { it.fill(0f) }
        fdnPos.fill(0)
        dampState.fill(0f)
        dcPrevIn.fill(0f)
        dcPrevOut.fill(0f)
        preDelayL.fill(0f)
        preDelayR.fill(0f)
        preDelayIndex = 0
        lowCutStateL = 0f
        lowCutInputL = 0f
        lowCutStateR = 0f
        lowCutInputR = 0f
        roomEmpty = true
    }

    private fun build(rate: Int) {
        val k = rate / 44_100.0
        val pad = (MaxModDepthMs * rate / 1000.0).roundToInt().coerceAtLeast(4) + 4
        modDepthSamples = (ModDepthMs * rate / 1000.0).toFloat().coerceAtMost((pad - 3).toFloat())
        lfoIncA = TwoPi * LfoHzA / rate
        lfoIncB = TwoPi * LfoHzB / rate

        val used = HashSet<Int>(FdnChannels)
        fdnLengths = IntArray(FdnChannels) { idx ->
            var len = (BaseFdnDelays[idx] * k).roundToInt().coerceAtLeast(29)
            if (len % 2 == 0) len++
            while (len in used) len += 2
            used += len
            len
        }
        fdnLines = Array(FdnChannels) { idx -> FloatArray(fdnLengths[idx] + pad) }
        fdnPos = IntArray(FdnChannels)

        diffusersL = Array(DiffuserDelaysL.size) { Allpass((DiffuserDelaysL[it] * k).roundToInt().coerceAtLeast(7)) }
        diffusersR = Array(DiffuserDelaysR.size) { Allpass((DiffuserDelaysR[it] * k).roundToInt().coerceAtLeast(7)) }

        val preSize = (rate * MaxPreDelayMs / 1000.0).roundToInt() + 2
        preDelayL = FloatArray(preSize)
        preDelayR = FloatArray(preSize)
        preDelayIndex = 0
        bypass.configure(rate)
        roomEmpty = false
        clearRoom()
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
        if (format != AudioProcessor.AudioFormat.NOT_SET &&
            (format.sampleRate != sampleRate || format.channelCount != channels)
        ) {
            sampleRate = format.sampleRate
            channels = format.channelCount
            build(sampleRate)
        } else {
            // a seek: the old room's tail belongs to music that's no longer playing
            clearRoom()
        }
        val params = service.reverb
        bypass.snap(params.enabled)
        val width = params.width.coerceIn(0f, 1f)
        val wetLevel = params.wet.coerceIn(0f, 1f) * OutputNorm
        wet1 = wetLevel * (width * 0.5f + 0.5f)
        wet2 = wetLevel * ((1f - width) * 0.5f)
        dryGain = params.dry.coerceIn(0f, 1f)
        mix = params.mix.coerceIn(0f, 1f)
    }

    override fun reset() {
        flush()
        pendingFormat = AudioProcessor.AudioFormat.NOT_SET
        sampleRate = 0
        channels = 0
    }

    private class Allpass(size: Int) {
        private val line = FloatArray(size.coerceAtLeast(1))
        private var index = 0

        fun process(input: Float): Float {
            val buffered = line[index]
            val v = input - buffered * DiffuserGain
            line[index] = v
            index = if (index + 1 == line.size) 0 else index + 1
            return buffered + v * DiffuserGain
        }

        fun clear() = line.fill(0f)
    }

    companion object {
        private val EMPTY_BUFFER: ByteBuffer = ByteBuffer.allocateDirect(0).order(ByteOrder.nativeOrder())

        private const val FdnChannels = 8
        private const val InvSqrt8 = 0.35355339f
        private const val TwoPi = 2.0 * PI

        // Mutually prime FDN delay lengths (samples @ 44.1 kHz, ~13.3 ms to ~58.0 ms)
        private val BaseFdnDelays = intArrayOf(587, 733, 919, 1153, 1429, 1747, 2113, 2557)
        private val DiffuserDelaysL = intArrayOf(131, 211)
        private val DiffuserDelaysR = intArrayOf(157, 241)
        private const val DiffuserGain = 0.55f

        private const val MinRt60Seconds = 0.25
        private const val MaxRt60Seconds = 4.50
        private const val MaxFeedbackGain = 0.985f
        private const val DcBlockHz = 18.0
        private const val InputInject = 0.42f
        private const val OutputNorm = 0.28f

        private const val LfoHzA = 0.37
        private const val LfoHzB = 0.53
        private const val ModDepthMs = 0.08
        private const val MaxModDepthMs = 0.12

        private const val MaxPreDelayMs = 150f
        private const val ToggleSeconds = 0.15f
        private const val AntiDenormal = 1e-18f
        private const val Knee = 0.89f

        /** soft knee above -1 dB instead of hard clip on dense orchestral / vocal rooms */
        private fun toPcm(sample: Float): Short {
            val a = abs(sample)
            val shaped = if (a <= Knee) sample else {
                val over = (a - Knee) / (1f - Knee)
                (Knee + (1f - Knee) * tanh(over)) * if (sample < 0) -1f else 1f
            }
            val s = (shaped * 32767f).roundToInt()
            return s.coerceIn(-32768, 32767).toShort()
        }
    }
}
