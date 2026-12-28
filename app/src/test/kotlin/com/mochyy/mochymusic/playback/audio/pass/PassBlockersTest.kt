package com.mochyy.mochymusic.playback.audio.pass

import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.mutablePreferencesOf
import com.mochyy.mochymusic.eq.EightDSettings
import com.mochyy.mochymusic.eq.EqSettings
import com.mochyy.mochymusic.eq.LoudnessSettings
import com.mochyy.mochymusic.eq.PlaybackSettings
import com.mochyy.mochymusic.eq.ReverbSettings
import com.mochyy.mochymusic.eq.SpatialSettings
import com.mochyy.mochymusic.eq.VocalSettings
import com.mochyy.mochymusic.eq.VolumeSettings
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PassBlockersTest {

    private fun cleanLab(
        eightDEnabled: Boolean = false,
        vocalEnabled: Boolean = false,
        adaptiveLoudness: Boolean = false,
    ) = LabSound(
        eq = EqSettings(enabled = false),
        reverb = ReverbSettings(enabled = false),
        loudness = LoudnessSettings(enabled = false, adaptive = adaptiveLoudness),
        spatial = SpatialSettings(enabled = false, mono = false),
        playback = PlaybackSettings(),
        volume = VolumeSettings(enabled = false, limit = 1f),
        eightD = EightDSettings(enabled = eightDEnabled),
        vocal = VocalSettings(enabled = vocalEnabled),
    )

    @Test
    fun `8D Audio, Vocal Enhancer, and Adaptive Loudness block AudioPass under AUDIO_FX`() {
        val prefs = mutablePreferencesOf().apply { clearPassBlockers() }
        assertTrue(passBlockersOf(prefs, cleanLab(), playerVolume = 1f).isEmpty())

        assertEquals(setOf(PassBlocker.AUDIO_FX), passBlockersOf(prefs, cleanLab(eightDEnabled = true), playerVolume = 1f))
        assertEquals(setOf(PassBlocker.AUDIO_FX), passBlockersOf(prefs, cleanLab(vocalEnabled = true), playerVolume = 1f))
        assertEquals(setOf(PassBlocker.AUDIO_FX), passBlockersOf(prefs, cleanLab(adaptiveLoudness = true), playerVolume = 1f))
    }

    @Test
    fun `PassBlockersBefore deserializes legacy JSON without eightD field cleanly`() {
        val json = Json { ignoreUnknownKeys = true }
        val legacyJson = """
            {
              "normalization": true,
              "crossmixMode": null,
              "crossfade": false,
              "transportEffect": null,
              "skipSilence": false,
              "haptics": false,
              "eq": false,
              "reverb": false,
              "loudness": false,
              "spatial": false,
              "mono": false,
              "playback": {},
              "volumeLimit": 1.0,
              "playerVolume": 1.0
            }
        """.trimIndent()
        val decoded = json.decodeFromString<PassBlockersBefore>(legacyJson)
        assertFalse(decoded.eightD)
        assertFalse(decoded.vocal)
        assertFalse(decoded.adaptiveLoudness)
        assertTrue(passBlockersOf(emptyPreferences(), cleanLab(false), 1f).contains(PassBlocker.NORMALIZATION))
    }
}
