package com.mochyy.mochymusic.playback

import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi

import com.mochyy.mochymusic.module.MatchedTrack
import com.mochyy.mochymusic.module.SourceStream
import com.mochyy.mochymusic.module.StreamFormat
import com.mochyy.mochymusic.module.monochrome.MonochromeModule
import com.mochyy.mochymusic.playback.audio.AudioSpectrum
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

@OptIn(UnstableApi::class)
class QualityAutoUpgradeTest {

    @Test
    fun `detects Monochrome as lossless and formats codec names cleanly`() {
        assertTrue(QualityAutoUpgrade.isLosslessConfigured(MonochromeModule(), emptyMap()))
        val flac = SourceStream(
            url = "https://cdn.example/track.flac",
            format = StreamFormat.Progressive,
            sourceLabel = "Monochrome",
            qualityLabel = "Hi-Res FLAC",
            codec = "FLAC",
            matched = MatchedTrack("1", "Kho Báu", "(S)TRONG", null, 197_000L, 0.99f),
        )
        assertEquals("FLAC", QualityAutoUpgrade.codecOf(flac))
        assertEquals("Opus", QualityAutoUpgrade.spoken("OPUS"))
        assertEquals("FLAC", QualityAutoUpgrade.spoken("FLAC"))
    }

    @Test
    fun `durationMatches accepts slight master drift and rejects MV edits`() {
        assertTrue(QualityAutoUpgrade.durationMatches(197_000L, 196_750L))
        assertTrue(QualityAutoUpgrade.durationMatches(200_000L, 204_500L))
        assertFalse(QualityAutoUpgrade.durationMatches(253_000L, 197_000L))
        assertFalse(QualityAutoUpgrade.durationMatches(0L, 197_000L))
    }

    @Test
    fun `compare detects onset lag and loudness difference between two copies`() {
        // Synthesize 120 frames (~2.4s @ 20ms step) with clear rhythmic beat pulses
        val mainFrames = ArrayList<SpectrumFrame>()
        val copyFrames = ArrayList<SpectrumFrame>()
        val lagMs = 60L // copy is 60ms behind main -> copy(t) aligns with main(t + 60)
        val levelOffset = 0.08f // ~ +4.5 dB louder on copy
        for (i in 0 until 120) {
            val t = i * 20L
            fun patternAt(ms: Long): FloatArray {
                val beat = ((ms / 240L) % 3L == 0L && (ms % 240L) < 40L)
                val accent = ((ms / 400L) % 2L == 0L && (ms % 400L) < 40L)
                val base = 0.25f + (if (beat) 0.42f else 0f) + (if (accent) 0.20f else 0f)
                return FloatArray(AudioSpectrum.Bands) { b -> (base - b * 0.002f).coerceIn(0.05f, 0.94f) }
            }
            mainFrames += t to patternAt(t)
            val copyBands = patternAt(t + lagMs).map { (it + levelOffset).coerceIn(0.05f, 0.94f) }.toFloatArray()
            copyFrames += t to copyBands
        }

        val match = QualityAutoUpgrade.compare(mainFrames, copyFrames)
        assertNotNull(match)
        assertTrue("Expected confident onset match", match!!.sure)
        assertTrue("Expected lag near +60ms, got ${match.lagMs}ms", abs(match.lagMs - lagMs) <= 12L)
        assertNotNull(match.levelDb)
        assertTrue("Expected positive dB diff (~4.5dB), got ${match.levelDb}", match.levelDb!! in 2.5f..6.5f)
    }
}
