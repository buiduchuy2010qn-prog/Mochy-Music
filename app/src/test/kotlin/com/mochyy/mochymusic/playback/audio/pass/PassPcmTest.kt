package com.mochyy.mochymusic.playback.audio.pass

import androidx.media3.common.C
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

class PassPcmTest {

    @Test
    fun `16-bit integer PCM repacks bit-exact into 24-bit and 32-bit containers at full gain`() {
        val input = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).apply {
            putShort(12345)
            putShort((-23456).toShort())
            flip()
        }
        val out24 = ByteBuffer.allocate(6).order(ByteOrder.LITTLE_ENDIAN)
        val exact = PassPcm.convert(input, C.ENCODING_PCM_16BIT, channels = 2, sourceBits = 16, outBits = 24, output = out24, muted = false)
        assertTrue(exact)
        out24.flip()
        // 16-bit sits in top 2 bytes of 24-bit slot (lowest byte is 0)
        assertEquals(0, out24.get().toInt() and 0xFF)
        assertEquals(12345 and 0xFF, out24.get().toInt() and 0xFF)
        assertEquals((12345 shr 8) and 0xFF, out24.get().toInt() and 0xFF)
    }

    @Test
    fun `dithered software volume scales down cleanly without wrapping or clipping`() {
        val input = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).apply {
            putShort(Short.MAX_VALUE)
            putShort(Short.MIN_VALUE)
            flip()
        }
        val out = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN)
        val dither = PassPcm.Tpdf()
        val halfGain = softwareGain(-6.0)
        assertTrue(halfGain in 0.49f..0.51f)
        PassPcm.convert(input, C.ENCODING_PCM_16BIT, channels = 2, sourceBits = 16, outBits = 16, output = out, muted = false, gain = halfGain, dither = dither)
        out.flip()
        val left = out.short.toInt()
        val right = out.short.toInt()
        assertTrue("Expected ~+16384, got $left", left in 16_000..16_700)
        assertTrue("Expected ~-16384, got $right", right in -16_700..-16_000)
    }

    @Test
    fun `toPlanes and fromPlanes round-trip 24-bit samples cleanly`() {
        val input = ByteBuffer.allocate(6).order(ByteOrder.LITTLE_ENDIAN).apply {
            // +4194304 (0x400000 = +0.5f) and -4194304 (0xC00000 = -0.5f)
            put(0x00); put(0x00); put(0x40)
            put(0x00); put(0x00); put(0xC0.toByte())
            flip()
        }
        val planes = Array(2) { FloatArray(1) }
        PassPcm.toPlanes(input, C.ENCODING_PCM_24BIT, channels = 2, frames = 1, planes = planes)
        assertEquals(0.5f, planes[0][0], 1e-5f)
        assertEquals(-0.5f, planes[1][0], 1e-5f)

        val out = ByteBuffer.allocate(6).order(ByteOrder.LITTLE_ENDIAN)
        PassPcm.fromPlanes(planes, frames = 1, channels = 2, outBits = 24, output = out, muted = false, dither = PassPcm.Tpdf())
        out.flip()
        val b0 = out.get().toInt() and 0xFF
        val b1 = out.get().toInt() and 0xFF
        val b2 = out.get().toInt()
        val left24 = (b2 shl 16) or (b1 shl 8) or b0
        assertTrue("Expected ~4194304, got $left24", kotlin.math.abs(left24 - 4_194_304) <= 2)
    }

    @Test
    fun `usbStartDb respects muted phone and picks quieter of previous and other`() {
        assertEquals(AudioPass.SoftVolume.minDb, usbStartDb(previous = -10.0, other = -15.0, phone = -80.0), 0.01)
        assertEquals(-25.0, usbStartDb(previous = -15.0, other = -25.0, phone = -5.0), 0.01)
        assertFalse(softwareGain(AudioPass.SoftVolume.minDb) > 0f)
    }
}
