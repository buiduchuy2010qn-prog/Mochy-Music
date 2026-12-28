// PassPcm.kt

package com.mochyy.mochymusic.playback.audio.pass

import androidx.media3.common.C
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.roundToLong

/** decoder pcm into the dac's integer container: repacks bit-exact at full scale, applies TPDF dither when scaling or resampling */
internal object PassPcm {

    /** what the passthrough takes from a decoder: little-endian integers, and float, which is how 24-bit flac comes out */
    val Encodings = setOf(C.ENCODING_PCM_16BIT, C.ENCODING_PCM_24BIT, C.ENCODING_PCM_32BIT, C.ENCODING_PCM_FLOAT)

    /** lightweight xorshift32 TPDF dither in (-1, 1) LSB */
    class Tpdf(private var state: Int = 0x2545F491) {
        fun next(): Float {
            state = state xor (state shl 13)
            state = state xor (state ushr 17)
            state = state xor (state shl 5)
            val a = (state and 0xFFFF) / 65536f
            val b = ((state ushr 16) and 0xFFFF) / 65536f
            return a - b
        }
    }

    fun bytesPerSample(encoding: Int): Int = when (encoding) {
        C.ENCODING_PCM_16BIT -> 2
        C.ENCODING_PCM_24BIT -> 3
        else -> 4
    }

    /** how many bits the song really has: the file's own depth when the extractor knew it, else what the decoder handed over */
    fun sourceBits(encoding: Int, fileEncoding: Int?): Int = when (fileEncoding) {
        C.ENCODING_PCM_16BIT -> 16
        C.ENCODING_PCM_24BIT -> 24
        C.ENCODING_PCM_32BIT -> 32
        else -> when (encoding) {
            C.ENCODING_PCM_16BIT -> 16
            C.ENCODING_PCM_32BIT -> 32
            else -> 24
        }
    }

    /** packs every whole frame of input into output; false when a float sample wasn't a whole step of the song's depth */
    fun convert(
        input: ByteBuffer,
        encoding: Int,
        channels: Int,
        sourceBits: Int,
        outBits: Int,
        output: ByteBuffer,
        muted: Boolean,
        gain: Float = 1f,
        dither: Tpdf? = null,
    ): Boolean {
        input.order(ByteOrder.LITTLE_ENDIAN)
        output.order(ByteOrder.LITTLE_ENDIAN)
        val inBytes = bytesPerSample(encoding)
        val samples = minOf(input.remaining() / (inBytes * channels), output.remaining() / (outBits / 8 * channels)) * channels
        val floatScale = (1L shl (minOf(sourceBits, 24) - 1)).toDouble()
        val floatShift = 32 - minOf(sourceBits, 24)
        var exact = true
        repeat(samples) {
            val sample = when (encoding) {
                C.ENCODING_PCM_16BIT -> input.short.toInt() shl 16
                C.ENCODING_PCM_24BIT -> {
                    val low = input.get().toInt() and 0xff
                    val mid = input.get().toInt() and 0xff
                    val high = input.get().toInt()
                    ((high shl 16) or (mid shl 8) or low) shl 8
                }
                C.ENCODING_PCM_32BIT -> input.int
                else -> {
                    val value = input.float.toDouble()
                    val step = (value * floatScale).roundToLong().coerceIn(-floatScale.toLong(), floatScale.toLong() - 1)
                    if (exact && abs(value * floatScale - step) > 1e-3) exact = false
                    step.toInt() shl floatShift
                }
            }
            val outSample = when {
                muted || gain <= 0f -> 0
                gain < 0.9999f && dither != null -> turnedDown(sample, gain, outBits, dither)
                else -> sample
            }
            put(output, outSample, outBits)
        }
        return exact
    }

    /** decoder PCM into float planes for SincResampler when the DAC cannot take the song's native rate */
    fun toPlanes(input: ByteBuffer, encoding: Int, channels: Int, frames: Int, planes: Array<FloatArray>) {
        input.order(ByteOrder.LITTLE_ENDIAN)
        when (encoding) {
            C.ENCODING_PCM_16BIT -> for (i in 0 until frames) for (c in 0 until channels) {
                planes[c][i] = input.short / 32768f
            }
            C.ENCODING_PCM_24BIT -> for (i in 0 until frames) for (c in 0 until channels) {
                val low = input.get().toInt() and 0xff
                val mid = input.get().toInt() and 0xff
                val high = input.get().toInt()
                planes[c][i] = ((high shl 16) or (mid shl 8) or low) / 8388608f
            }
            C.ENCODING_PCM_32BIT -> for (i in 0 until frames) for (c in 0 until channels) {
                planes[c][i] = (input.int / 2147483648.0).toFloat()
            }
            else -> for (i in 0 until frames) for (c in 0 until channels) {
                planes[c][i] = input.float
            }
        }
    }

    /** float planes from SincResampler into the DAC's integer container with TPDF dither at up to 24-bit precision */
    fun fromPlanes(
        planes: Array<FloatArray>,
        frames: Int,
        channels: Int,
        outBits: Int,
        output: ByteBuffer,
        muted: Boolean,
        dither: Tpdf,
        gain: Float = 1f,
    ) {
        output.order(ByteOrder.LITTLE_ENDIAN)
        val depth = minOf(outBits, 24)
        val scale = (1L shl (depth - 1)).toFloat() * gain
        val low = -(1 shl (depth - 1))
        val high = (1 shl (depth - 1)) - 1
        val shift = 32 - depth
        for (i in 0 until frames) {
            for (c in 0 until channels) {
                val v = planes[c][i]
                val step = if (muted || gain <= 0f || !v.isFinite()) {
                    0
                } else {
                    (v * scale + dither.next()).roundToInt().coerceIn(low, high)
                }
                put(output, step shl shift, outBits)
            }
        }
    }

    private fun turnedDown(sample: Int, gain: Float, outBits: Int, dither: Tpdf): Int {
        val depth = minOf(outBits, 24)
        val shift = 32 - depth
        val low = -(1 shl (depth - 1))
        val high = (1 shl (depth - 1)) - 1
        val step = ((sample shr shift) * gain + dither.next()).roundToInt().coerceIn(low, high)
        return step shl shift
    }

    private fun put(output: ByteBuffer, sample: Int, bits: Int) {
        when (bits) {
            16 -> output.putShort((sample shr 16).toShort())
            24 -> {
                output.put((sample shr 8).toByte())
                output.put((sample shr 16).toByte())
                output.put((sample shr 24).toByte())
            }
            else -> output.putInt(sample)
        }
    }
}
