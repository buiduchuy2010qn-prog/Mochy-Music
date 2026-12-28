package com.mochyy.mochymusic.eq.audio

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.sin

/**
 * ITU-R BS.1770-4 / EBU R128 style 4× oversampling polyphase FIR true-peak estimator.
 *
 * Detects inter-sample peaks that sit between consecutive PCM samples (commonly +1 to +3 dBTP on
 * modern masters) so limiters prevent clipping inside DAC reconstruction filters and Bluetooth
 * codecs. Quiet passages skip the fractional-phase convolutions via a per-channel hot-sample
 * countdown, keeping steady-state CPU overhead near zero.
 */
class TruePeakDetector {

    private var channels = 0
    private var history = DoubleArray(0)
    private var writePos = 0
    private var hotCountdown = IntArray(0)

    fun configure(channels: Int) {
        this.channels = channels.coerceAtLeast(0)
        history = DoubleArray(this.channels * Taps)
        hotCountdown = IntArray(this.channels)
        writePos = 0
    }

    fun reset() {
        history.fill(0.0)
        hotCountdown.fill(0)
        writePos = 0
    }

    /**
     * Feeds one interleaved frame from [buffer] at [offset] and returns the maximum true-peak
     * magnitude across all channels for this frame.
     */
    fun processFrame(buffer: DoubleArray, offset: Int): Double {
        if (channels <= 0) return 0.0
        var framePeak = 0.0
        for (c in 0 until channels) {
            val peak = processChannel(c, buffer[offset + c])
            if (peak > framePeak) framePeak = peak
        }
        writePos = if (writePos + 1 == Taps) 0 else writePos + 1
        return framePeak
    }

    /**
     * Convenience overload for stereo/mono float audio processors (such as [LoudnessAudioProcessor]).
     */
    fun processStereo(left: Float, right: Float): Float {
        if (channels <= 0) return max(abs(left), abs(right))
        var framePeak = processChannel(0, left.toDouble())
        if (channels >= 2) {
            val rPeak = processChannel(1, right.toDouble())
            if (rPeak > framePeak) framePeak = rPeak
        }
        writePos = if (writePos + 1 == Taps) 0 else writePos + 1
        return framePeak.toFloat()
    }

    private fun processChannel(channel: Int, sample: Double): Double {
        val base = channel * Taps
        history[base + writePos] = sample
        val absSample = abs(sample)
        if (absSample >= HotThreshold) {
            hotCountdown[channel] = Taps
        }
        // Center tap (phase 0) corresponds to delay = CenterTap samples
        var centerIdx = writePos - CenterTap
        if (centerIdx < 0) centerIdx += Taps
        var peak = max(absSample, abs(history[base + centerIdx]))

        val remaining = hotCountdown[channel]
        if (remaining <= 0) return peak
        hotCountdown[channel] = remaining - 1

        // Evaluate the three fractional phases (0.25, 0.50, 0.75) via circular 12-tap FIR
        var s1 = 0.0
        var s2 = 0.0
        var s3 = 0.0
        var idx = writePos
        for (k in 0 until Taps) {
            val x = history[base + idx]
            s1 += x * Phase1[k]
            s2 += x * Phase2[k]
            s3 += x * Phase3[k]
            idx = if (idx == 0) Taps - 1 else idx - 1
        }
        peak = max(peak, abs(s1))
        peak = max(peak, abs(s2))
        peak = max(peak, abs(s3))
        return peak
    }

    companion object {
        internal const val Taps = 12
        private const val CenterTap = 5

        /**
         * Below -7 dBFS (~0.45) across all 12 taps, a 4× sinc interpolator cannot exceed ~0.68,
         * which stays far below any limiting ceiling, so fractional phases can be bypassed safely.
         */
        private const val HotThreshold = 0.45

        private const val KaiserBeta = 5.5
        private const val Cutoff = 0.94

        // Fractional phase kernels at offsets +0.25, +0.50, +0.75 relative to tap index CenterTap
        internal val Phase1 = buildPhaseKernel(0.25)
        internal val Phase2 = buildPhaseKernel(0.50)
        internal val Phase3 = buildPhaseKernel(0.75)

        private fun buildPhaseKernel(fraction: Double): DoubleArray {
            val kernel = DoubleArray(Taps)
            val halfSpan = (Taps - 1) * 0.5
            val i0Beta = besselI0(KaiserBeta)
            var sum = 0.0
            for (k in 0 until Taps) {
                val x = (k - CenterTap) - fraction
                val sinc = if (abs(x) < 1e-9) {
                    Cutoff
                } else {
                    sin(PI * Cutoff * x) / (PI * x)
                }
                val u = (k - halfSpan) / halfSpan
                val arg = 1.0 - u * u
                val window = if (arg > 0.0) besselI0(KaiserBeta * kotlin.math.sqrt(arg)) / i0Beta else 0.0
                val tap = sinc * window
                kernel[k] = tap
                sum += tap
            }
            // Normalize to exact unity DC gain so flat signals never drift
            if (sum != 0.0) {
                for (k in 0 until Taps) kernel[k] /= sum
            }
            return kernel
        }

        private fun besselI0(x: Double): Double {
            var sum = 1.0
            var term = 1.0
            val halfX = x * 0.5
            for (k in 1..20) {
                term *= (halfX / k) * (halfX / k)
                sum += term
                if (term < 1e-12 * sum) break
            }
            return sum
        }
    }
}
