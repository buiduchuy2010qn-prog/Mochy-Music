package com.mochyy.mochymusic.eq

import android.content.Context
import androidx.core.content.edit
import com.mochyy.mochymusic.eq.audio.Biquad
import com.mochyy.mochymusic.eq.audio.EightDParams
import com.mochyy.mochymusic.eq.audio.LoudnessParams
import com.mochyy.mochymusic.eq.audio.PeakLimiter
import com.mochyy.mochymusic.eq.audio.ReplayGainMode
import com.mochyy.mochymusic.eq.audio.ReplayGainParams
import com.mochyy.mochymusic.eq.audio.ResponseCurve
import com.mochyy.mochymusic.eq.audio.SpatialMode
import com.mochyy.mochymusic.eq.audio.SpatialParams
import com.mochyy.mochymusic.eq.audio.VocalParams
import com.mochyy.mochymusic.eq.audio.VolumeCurve
import com.mochyy.mochymusic.eq.autoeq.AutoEqTuning
import com.mochyy.mochymusic.eq.autoeq.HeadphoneForm
import com.mochyy.mochymusic.eq.data.EQProfileRepository
import com.mochyy.mochymusic.eq.data.FilterType
import com.mochyy.mochymusic.eq.data.ParametricEQ
import com.mochyy.mochymusic.eq.data.ParametricEQBand
import com.mochyy.mochymusic.playback.audio.AudioOutputs
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import timber.log.Timber
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.max
import kotlin.math.pow

/** what sonic, the player's speed stage, can do */
const val MinSpeed = 0.1f
const val MaxSpeed = 8f

/** a headphone correction picked from the autoeq database, with the filters it came to */
@Serializable
data class AutoEqCorrection(
    val model: String,
    val source: String,
    val rig: String? = null,
    val path: String,
    val form: HeadphoneForm = HeadphoneForm.OverEar,
    val tuning: AutoEqTuning = AutoEqTuning(),
    val filters: List<ParametricEQBand>,
    val preamp: Double,
)

@Serializable
data class EqPreset(
    val id: String,
    val name: String,
    val nodes: List<ParametricEQBand>,
    val preamp: Double = 0.0,
)

@Serializable
data class EqSettings(
    val enabled: Boolean = false,
    /** the user's own curve: the graph's nodes and the bands' sliders are the same list */
    val nodes: List<ParametricEQBand> = EqPresets.flatNodes(),
    val preamp: Double = 0.0,
    /** pulls the level down by the part of the boost the limiter can't catch, so nothing clips */
    val autoPreamp: Boolean = true,
    /** the preset the curve still matches; null once it's been edited */
    val presetId: String? = EqPresets.FlatId,
    val correction: AutoEqCorrection? = null,
    val correctionEnabled: Boolean = true,
)

@Serializable
data class LoudnessSettings(
    val enabled: Boolean = false,
    val boostDb: Float = 4f,
    val compression: Float = 0.3f,
    val adaptive: Boolean = false,
    val adaptiveStrength: Float = 0.65f,
) {
    val isActive: Boolean get() = enabled || adaptive

    fun toParams() = LoudnessParams(enabled, boostDb, compression, adaptive, adaptiveStrength.coerceIn(0f, 1f))
}

@Serializable
data class SpatialSettings(
    val enabled: Boolean = false,
    val mode: SpatialMode = SpatialMode.Crossfeed,
    val cutoffHz: Float = 700f,
    val feedDb: Float = 4.5f,
    val speakerAngle: Float = 30f,
    val amount: Float = 1f,
    /** dolby atmos / surround rendered binaurally by mochy rather than by the device */
    val surround: Boolean = false,
    /** both ears hear the whole mix */
    val mono: Boolean = false,
) {
    fun toParams() = SpatialParams(enabled, mode, cutoffHz, feedDb, speakerAngle, amount, surround, mono)
}

/** "even out songs" for files that carry replaygain (monochrome's flacs, many local files) */
@Serializable
data class NormalizeSettings(
    val replayGainMode: ReplayGainMode = ReplayGainMode.Track,
    val preampDb: Float = 3f,
) {
    fun toParams() = ReplayGainParams(replayGainMode, preampDb)
}

@Serializable
data class PlaybackSettings(
    val speed: Float = 1f,
    /** off: pitch follows speed, like a record played fast or slow */
    val preservePitch: Boolean = true,
    /** semitones, while pitch is preserved */
    val pitchSemitones: Float = 0f,
) {
    val pitch: Float
        get() = if (preservePitch) 2f.pow(pitchSemitones / 12f) else speed

    val isNormal: Boolean get() = speed == 1f && pitch == 1f
}

@Serializable
data class VolumeSettings(
    val enabled: Boolean = false,
    val exponent: Float = 2f,
    val limit: Float = 1f,
) {
    fun toCurve() = VolumeCurve(enabled, exponent, limit)
}

@Serializable
data class EightDSettings(
    val enabled: Boolean = false,
    val rotationSpeedHz: Float = 0.15f,
    val depth: Float = 0.85f,
    val reverbLevel: Float = 0.4f,
) {
    fun normalized() = copy(
        rotationSpeedHz = rotationSpeedHz.coerceIn(0.05f, 0.5f),
        depth = depth.coerceIn(0f, 1f),
        reverbLevel = reverbLevel.coerceIn(0f, 1f),
    )

    fun toParams() = EightDParams(enabled, rotationSpeedHz, depth, reverbLevel)
}

@Serializable
data class VocalSettings(
    val enabled: Boolean = false,
    val clarity: Float = 0.55f,
    val warmth: Float = 0.30f,
    val deEss: Float = 0.50f,
) {
    fun normalized() = copy(
        clarity = clarity.coerceIn(0f, 1f),
        warmth = warmth.coerceIn(0f, 1f),
        deEss = deEss.coerceIn(0f, 1f),
    )

    fun toParams() = VocalParams(enabled, clarity, warmth, deEss)
}

/** everything audio lab sets (equalizer and audio fx), each change goes to the players live and is saved a moment later, so a slider can be dragged freely */
@Singleton
class AudioLabStore @Inject constructor(
    @ApplicationContext context: Context,
    private val equalizerService: EqualizerService,
    private val audioFx: AudioFxService,
    private val legacyProfiles: EQProfileRepository,
) {
    private val prefs = context.getSharedPreferences("audio_lab", Context.MODE_PRIVATE)
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val saveLock = Any()
    private var saveJob: Job? = null
    private val headroomCurve = ResponseCurve(ResponseCurve.logSpaced(160))
    private val boostRoom = headroomCurve.frequencies.map(PeakLimiter::boostRoomDb).toDoubleArray()

    private val _eq = MutableStateFlow(load("eq") ?: EqSettings())
    val eq: StateFlow<EqSettings> = _eq.asStateFlow()

    // the playing song's own preset from its edit sheet, heard instead of the curve above; never saved, the service sets it per song
    private val _songPreset = MutableStateFlow<EqPreset?>(null)
    val songPreset: StateFlow<EqPreset?> = _songPreset.asStateFlow()

    private val _reverb = MutableStateFlow(load("reverb") ?: ReverbSettings())
    val reverb: StateFlow<ReverbSettings> = _reverb.asStateFlow()

    private val _presets = MutableStateFlow(load<List<EqPreset>>("presets") ?: emptyList())
    val presets: StateFlow<List<EqPreset>> = _presets.asStateFlow()

    private val _loudness = MutableStateFlow(load("loudness") ?: LoudnessSettings())
    val loudness: StateFlow<LoudnessSettings> = _loudness.asStateFlow()

    private val _spatial = MutableStateFlow(load("spatial") ?: SpatialSettings())
    val spatial: StateFlow<SpatialSettings> = _spatial.asStateFlow()

    private val _eightD = MutableStateFlow((load("eight_d") ?: EightDSettings()).normalized())
    val eightD: StateFlow<EightDSettings> = _eightD.asStateFlow()

    private val _vocal = MutableStateFlow((load("vocal") ?: VocalSettings()).normalized())
    val vocal: StateFlow<VocalSettings> = _vocal.asStateFlow()

    /** MusicService applies this to whichever player is playing */
    private val _playback = MutableStateFlow(load("playback") ?: PlaybackSettings())
    val playback: StateFlow<PlaybackSettings> = _playback.asStateFlow()

    private val _volume = MutableStateFlow(load("volume") ?: VolumeSettings())
    val volume: StateFlow<VolumeSettings> = _volume.asStateFlow()

    private val _normalize = MutableStateFlow(load("normalize") ?: NormalizeSettings())
    val normalize: StateFlow<NormalizeSettings> = _normalize.asStateFlow()

    /** Per-device Audio Lab profiles (#1): remembers EQ + AutoEq + Spatial + 8D + Loudness + Reverb per output route */
    private val _deviceProfilesEnabled = MutableStateFlow(prefs.getBoolean("device_profiles_enabled", true))
    val deviceProfilesEnabled: StateFlow<Boolean> = _deviceProfilesEnabled.asStateFlow()

    private val _deviceProfiles = MutableStateFlow(
        DeviceAudioProfileEngine.decodeProfiles(prefs.getString("device_profiles", null)),
    )
    val deviceProfiles: StateFlow<Map<String, DeviceAudioProfile>> = _deviceProfiles.asStateFlow()

    private val _activeDevice = MutableStateFlow<ActiveAudioDevice?>(null)
    val activeDevice: StateFlow<ActiveAudioDevice?> = _activeDevice.asStateFlow()

    /** Last output route persisted from the previous session so cold-start unplugging cannot bleed headphone FX onto speakers. */
    private var lastPersistedDevice: ActiveAudioDevice? = run {
        val kindName = prefs.getString("last_active_device_kind", null) ?: return@run null
        val kind = runCatching { AudioOutputs.Kind.valueOf(kindName) }.getOrNull() ?: return@run null
        val name = prefs.getString("last_active_device_name", "").orEmpty()
        DeviceAudioProfileEngine.activeDeviceOf(kind, name)
    }

    private val profileLock = Any()
    private var suppressDeviceRecordingDepth = 0

    /** whether anything here changes the sound: offloaded playback skips every effect, so it has to stay off while this is true */
    val shapesSound: Flow<Boolean> = combine(
        combine(eq, reverb, loudness, spatial, songPreset) { eq, reverb, loudness, spatial, songPreset ->
            eq.enabled || songPreset != null || reverb.enabled || loudness.isActive || spatial.enabled || spatial.mono
        },
        combine(eightD, vocal) { eightD, vocal -> eightD.enabled || vocal.enabled },
    ) { others, extra -> others || extra }.distinctUntilChanged()

    init {
        migrateLegacyEqualizer()
        pushEq()
        pushFx()
    }

    fun updateReverb(transform: (ReverbSettings) -> ReverbSettings) {
        _reverb.update(transform)
        pushFx()
        recordActiveDeviceEdit()
        scheduleSave()
    }

    fun updateLoudness(transform: (LoudnessSettings) -> LoudnessSettings) {
        _loudness.update(transform)
        pushFx()
        recordActiveDeviceEdit()
        scheduleSave()
    }

    fun updateSpatial(transform: (SpatialSettings) -> SpatialSettings) {
        _spatial.update(transform)
        pushFx()
        recordActiveDeviceEdit()
        scheduleSave()
    }

    fun updateEightD(transform: (EightDSettings) -> EightDSettings) {
        _eightD.update { transform(it).normalized() }
        pushFx()
        recordActiveDeviceEdit()
        scheduleSave()
    }

    fun updateVocal(transform: (VocalSettings) -> VocalSettings) {
        _vocal.update { transform(it).normalized() }
        pushFx()
        recordActiveDeviceEdit()
        scheduleSave()
    }

    fun updatePlayback(transform: (PlaybackSettings) -> PlaybackSettings) {
        _playback.update { transform(it).let { s -> s.copy(speed = s.speed.coerceIn(MinSpeed, MaxSpeed)) } }
        scheduleSave()
    }

    fun updateNormalize(transform: (NormalizeSettings) -> NormalizeSettings) {
        _normalize.update(transform)
        pushFx()
        scheduleSave()
    }

    fun updateVolume(transform: (VolumeSettings) -> VolumeSettings) {
        _volume.update(transform)
        pushFx()
        scheduleSave()
    }

    fun updateEq(transform: (EqSettings) -> EqSettings) {
        _eq.update(transform)
        pushEq()
        recordActiveDeviceEdit()
        scheduleSave()
    }

    // ---- Per-device Audio Lab profiles (#1) --------------------------------------------------

    fun currentProfileSnapshot(): AudioLabProfileSnapshot = AudioLabProfileSnapshot(
        eq = _eq.value,
        spatial = _spatial.value,
        eightD = _eightD.value,
        loudness = _loudness.value,
        reverb = _reverb.value,
        vocal = _vocal.value,
    )

    /**
     * Runs external audio config mutations (cloud sync / offline backup restore) without stamping
     * the currently connected output device's profile with a synthetic `nowMs` timestamp.
     */
    fun runWithoutDeviceProfileRecording(block: () -> Unit) {
        synchronized(profileLock) {
            suppressDeviceRecordingDepth++
            try {
                block()
            } finally {
                suppressDeviceRecordingDepth--
            }
        }
    }

    private fun recordActiveDeviceEdit() {
        synchronized(profileLock) {
            if (suppressDeviceRecordingDepth > 0) return
            val updated = DeviceAudioProfileEngine.recordEdit(
                enabled = _deviceProfilesEnabled.value,
                profiles = _deviceProfiles.value,
                activeDevice = _activeDevice.value,
                newSnapshot = currentProfileSnapshot(),
                nowMs = System.currentTimeMillis(),
            )
            if (updated != _deviceProfiles.value) {
                _deviceProfiles.value = updated
            }
        }
    }

    private fun applyProfileSnapshot(snapshot: AudioLabProfileSnapshot) {
        val normalized = snapshot.normalized()
        suppressDeviceRecordingDepth++
        try {
            _eq.value = normalized.eq
            _spatial.value = normalized.spatial
            _eightD.value = normalized.eightD
            _loudness.value = normalized.loudness
            _reverb.value = normalized.reverb
            _vocal.value = normalized.vocal
            pushEq()
            pushFx()
        } finally {
            suppressDeviceRecordingDepth--
        }
    }

    /**
     * Called when the active Android audio output changes (Bluetooth headset, wired, USB DAC,
     * HDMI, or phone speaker). Returns the activated [ActiveAudioDevice] when a profile was
     * automatically switched (after initial startup) so the service can show a subtle indicator.
     */
    fun onAudioOutputChanged(kind: AudioOutputs.Kind, productName: String): ActiveAudioDevice? {
        val newDevice = DeviceAudioProfileEngine.activeDeviceOf(kind, productName)
        var notifySwitched: ActiveAudioDevice? = null
        synchronized(profileLock) {
            val livePrevious = _activeDevice.value
            // On cold start, use the last persisted output device if the route changed while the app was closed
            // so headphone AutoEq/Spatial/8D never bleeds onto phone speakers.
            val effectivePrevious = livePrevious
                ?: lastPersistedDevice?.takeIf { it.key != newDevice.key }
            val outcome = DeviceAudioProfileEngine.onDeviceSwitch(
                enabled = _deviceProfilesEnabled.value,
                profiles = _deviceProfiles.value,
                previousDevice = effectivePrevious,
                newDevice = newDevice,
                currentSnapshot = currentProfileSnapshot(),
                nowMs = System.currentTimeMillis(),
            )
            _activeDevice.value = newDevice
            lastPersistedDevice = newDevice
            if (outcome.updatedProfiles != _deviceProfiles.value) {
                _deviceProfiles.value = outcome.updatedProfiles
            }
            if (outcome.applySnapshot != null) {
                applyProfileSnapshot(outcome.applySnapshot)
                if (livePrevious != null && outcome.restoredSavedProfile) {
                    notifySwitched = newDevice
                }
            }
        }
        persistNowAsync()
        return notifySwitched
    }

    fun setDeviceProfilesEnabled(enabled: Boolean) {
        synchronized(profileLock) {
            if (_deviceProfilesEnabled.value == enabled) return
            _deviceProfilesEnabled.value = enabled
            if (enabled) {
                val active = _activeDevice.value
                if (active != null) {
                    val saved = _deviceProfiles.value[active.key]
                    if (saved != null) {
                        applyProfileSnapshot(saved.snapshot)
                    } else if (suppressDeviceRecordingDepth == 0) {
                        _deviceProfiles.value = DeviceAudioProfileEngine.recordEdit(
                            enabled = true,
                            profiles = _deviceProfiles.value,
                            activeDevice = active,
                            newSnapshot = currentProfileSnapshot(),
                            nowMs = System.currentTimeMillis(),
                        )
                    }
                }
            }
        }
        persistNowAsync()
    }

    fun saveCurrentToActiveDevice() {
        synchronized(profileLock) {
            val active = _activeDevice.value ?: return
            _deviceProfiles.value = DeviceAudioProfileEngine.recordEdit(
                enabled = true,
                profiles = _deviceProfiles.value,
                activeDevice = active,
                newSnapshot = currentProfileSnapshot(),
                nowMs = System.currentTimeMillis(),
            )
        }
        persistNowAsync()
    }

    fun applyDeviceProfile(key: String) {
        synchronized(profileLock) {
            val profile = _deviceProfiles.value[key] ?: return
            applyProfileSnapshot(profile.snapshot)
            val active = _activeDevice.value
            if (_deviceProfilesEnabled.value && active != null && active.key != key) {
                _deviceProfiles.value = DeviceAudioProfileEngine.recordEdit(
                    enabled = true,
                    profiles = _deviceProfiles.value,
                    activeDevice = active,
                    newSnapshot = profile.snapshot,
                    nowMs = System.currentTimeMillis(),
                )
            }
        }
        persistNowAsync()
    }

    fun deleteDeviceProfile(key: String) {
        synchronized(profileLock) {
            if (!_deviceProfiles.value.containsKey(key)) return
            val next = LinkedHashMap(_deviceProfiles.value)
            next.remove(key)
            _deviceProfiles.value = next
        }
        persistNowAsync()
    }

    fun exportDeviceProfilesCompactJson(
        maxProfiles: Int = DeviceAudioProfileEngine.MaxCloudProfiles,
        maxChars: Int = 8_192,
    ): String? =
        DeviceAudioProfileEngine.encodeProfilesCompact(_deviceProfiles.value, maxProfiles, maxChars)

    fun exportDeviceProfilesFullJson(): String =
        DeviceAudioProfileEngine.encodeProfiles(_deviceProfiles.value)

    fun mergeDeviceProfilesJson(
        raw: String?,
        onlyIfEmpty: Boolean = false,
        applyIfActivePresent: Boolean = false,
    ): Boolean {
        val remote = DeviceAudioProfileEngine.decodeProfiles(raw)
        if (remote.isEmpty()) return false
        var changed = false
        synchronized(profileLock) {
            val local = _deviceProfiles.value
            if (onlyIfEmpty && local.isNotEmpty()) return false
            val merged = DeviceAudioProfileEngine.mergeProfiles(local, remote)
            if (merged != local) {
                _deviceProfiles.value = merged
                changed = true
            }
            val active = _activeDevice.value
            if (_deviceProfilesEnabled.value && active != null) {
                val updatedActive = merged[active.key]
                val prevActive = local[active.key]
                val shouldApply = updatedActive != null && (
                    applyIfActivePresent ||
                        prevActive == null ||
                        updatedActive.updatedAtMs > prevActive.updatedAtMs
                    )
                if (shouldApply && updatedActive.snapshot.normalized() != currentProfileSnapshot().normalized()) {
                    applyProfileSnapshot(updatedActive.snapshot)
                    changed = true
                }
            }
        }
        if (changed) persistNowAsync()
        return changed
    }

    fun savePreset(name: String) {
        val current = _eq.value
        val preset = EqPreset("user_${System.currentTimeMillis()}", name.trim(), current.nodes, current.preamp)
        _presets.update { it + preset }
        updateEq { it.copy(presetId = preset.id) }
    }

    // a song's own preset while it plays, null to go back to the user's curve; the headphone correction stays on either way
    fun useSongPreset(preset: EqPreset?) {
        if (_songPreset.value == preset) return
        _songPreset.value = preset
        pushEq()
    }

    // a built in or saved preset by its id, as the song edit sheet stores it
    fun presetById(id: String): EqPreset? =
        _presets.value.firstOrNull { it.id == id }
            ?: EqPresets.BuiltIn.firstOrNull { it.id == id }?.let { EqPreset(it.id, it.name, it.nodes) }

    fun deletePreset(id: String) {
        _presets.update { list -> list.filterNot { it.id == id } }
        if (_eq.value.presetId == id) updateEq { it.copy(presetId = null) } else scheduleSave()
    }

    /** the db the auto preamp takes off for settings (0 or less): only the boost the limiter can't catch, taking off all of it left a bass boost no louder than no eq */
    fun autoHeadroom(settings: EqSettings = _eq.value): Double = synchronized(headroomCurve) {
        val response = headroomCurve.response(audibleBands(settings))
        var over = 0.0
        for (i in response.indices) over = max(over, response[i] - boostRoom[i])
        -over
    }

    /** what the processors play for settings; null is a straight wire */
    fun design(settings: EqSettings): ParametricEQ? {
        if (!settings.enabled) return null
        val bands = audibleBands(settings)
        val correction = settings.correction
        val headroom = when {
            settings.autoPreamp -> autoHeadroom(settings)
            settings.correctionEnabled && correction != null -> correction.preamp
            else -> 0.0
        }
        val preamp = settings.preamp + headroom
        if (bands.isEmpty() && preamp == 0.0) return null
        return ParametricEQ(preamp = preamp, bands = bands)
    }

    private fun audibleBands(settings: EqSettings): List<ParametricEQBand> {
        val own = settings.nodes.filter(Biquad::isAudible)
        val correction = if (settings.correctionEnabled) settings.correction?.filters.orEmpty() else emptyList()
        return own + correction.filter(Biquad::isAudible)
    }

    private fun pushEq() {
        val song = _songPreset.value
        val playing = if (song == null) _eq.value else _eq.value.copy(enabled = true, nodes = song.nodes, preamp = song.preamp, presetId = song.id)
        equalizerService.apply(design(playing))
    }

    private fun pushFx() {
        audioFx.reverb = _reverb.value.toParams()
        audioFx.loudness = _loudness.value.toParams()
        audioFx.spatial = _spatial.value.toParams()
        audioFx.eightD = _eightD.value.toParams()
        audioFx.vocal = _vocal.value.toParams()
        audioFx.replayGain = _normalize.value.toParams()
        val curve = _volume.value.toCurve()
        if (curve != audioFx.volumeCurve) audioFx.volumeCurve = curve
    }

    private fun scheduleSave() {
        synchronized(saveLock) {
            saveJob?.cancel()
            saveJob = scope.launch {
                delay(400)
                writePrefsNow()
            }
        }
    }

    private fun persistNowAsync() {
        synchronized(saveLock) {
            saveJob?.cancel()
            saveJob = scope.launch {
                writePrefsNow()
            }
        }
    }

    private fun writePrefsNow() {
        val lastDev = synchronized(profileLock) { lastPersistedDevice ?: _activeDevice.value }
        prefs.edit {
            putString("eq", json.encodeToString(EqSettings.serializer(), _eq.value))
            putString("reverb", json.encodeToString(ReverbSettings.serializer(), _reverb.value))
            putString("loudness", json.encodeToString(LoudnessSettings.serializer(), _loudness.value))
            putString("spatial", json.encodeToString(SpatialSettings.serializer(), _spatial.value))
            putString("eight_d", json.encodeToString(EightDSettings.serializer(), _eightD.value))
            putString("vocal", json.encodeToString(VocalSettings.serializer(), _vocal.value))
            putString("playback", json.encodeToString(PlaybackSettings.serializer(), _playback.value))
            putString("volume", json.encodeToString(VolumeSettings.serializer(), _volume.value))
            putString("normalize", json.encodeToString(NormalizeSettings.serializer(), _normalize.value))
            putBoolean("device_profiles_enabled", _deviceProfilesEnabled.value)
            putString("device_profiles", DeviceAudioProfileEngine.encodeProfiles(_deviceProfiles.value))
            if (lastDev != null) {
                putString("last_active_device_kind", lastDev.kind.name)
                putString("last_active_device_name", lastDev.displayName)
            }
            putString(
                "presets",
                json.encodeToString(kotlinx.serialization.builtins.ListSerializer(EqPreset.serializer()), _presets.value),
            )
        }
    }

    private inline fun <reified T> load(key: String): T? = prefs.getString(key, null)?.let {
        runCatching { json.decodeFromString<T>(it) }
            .onFailure { e -> Timber.tag("AudioLab").w(e, "Couldn't read saved $key") }
            .getOrNull()
    }

    /** brings over the old 10-band screen's curve and any profiles saved with it, once */
    private fun migrateLegacyEqualizer() {
        if (prefs.getBoolean("migrated_legacy_eq", false)) return
        runCatching {
            val legacyActive = legacyProfiles.getActiveProfile()
            if (prefs.getString("eq", null) == null && legacyActive != null && legacyActive.bands.isNotEmpty()) {
                _eq.value = EqSettings(
                    enabled = true,
                    nodes = legacyActive.bands,
                    preamp = legacyActive.preamp,
                    presetId = null,
                )
            }
            val saved = legacyProfiles.getSortedProfiles().filter { it.id != "musicfy_custom_eq" && it.bands.isNotEmpty() }
            if (saved.isNotEmpty()) {
                _presets.update { it + saved.map { p -> EqPreset("legacy_${p.id}", p.name, p.bands, p.preamp) } }
            }
        }.onFailure { Timber.tag("AudioLab").w(it, "Legacy equalizer migration failed") }
        prefs.edit { putBoolean("migrated_legacy_eq", true) }
        scheduleSave()
    }
}

/** the built-in curves, as gains for the ten classic bands */
object EqPresets {
    const val FlatId = "flat"

    val Frequencies = doubleArrayOf(31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0)
    private const val OctaveQ = 1.41

    class Preset(val id: String, val name: String, val gains: DoubleArray) {
        val nodes: List<ParametricEQBand> get() = nodesFor(gains)
    }

    fun nodesFor(gains: DoubleArray): List<ParametricEQBand> = Frequencies.mapIndexed { i, f ->
        ParametricEQBand(frequency = f, gain = gains.getOrElse(i) { 0.0 }, q = OctaveQ, filterType = FilterType.PK)
    }

    fun flatNodes(): List<ParametricEQBand> = nodesFor(DoubleArray(Frequencies.size))

    val BuiltIn = listOf(
        Preset(FlatId, "Flat", doubleArrayOf(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0)),
        Preset("acoustic", "Acoustic", doubleArrayOf(4.5, 4.5, 3.5, 1.0, 1.5, 1.5, 3.0, 3.5, 3.0, 1.5)),
        Preset("bass_boost", "Bass Booster", doubleArrayOf(5.5, 4.5, 3.5, 2.5, 1.2, 0.0, 0.0, 0.0, 0.0, 0.0)),
        Preset("bass_cut", "Bass Reducer", doubleArrayOf(-5.5, -4.5, -3.5, -2.5, -1.2, 0.0, 0.0, 0.0, 0.0, 0.0)),
        Preset("classical", "Classical", doubleArrayOf(4.5, 3.5, 3.0, 2.5, -1.5, -1.5, 0.0, 2.0, 3.0, 3.5)),
        Preset("dance", "Dance", doubleArrayOf(3.5, 6.5, 5.0, 0.0, 2.0, 3.5, 5.0, 4.5, 3.5, 0.0)),
        Preset("deep", "Deep", doubleArrayOf(5.0, 3.5, 1.5, 1.0, 3.0, 2.5, 1.5, -2.0, -3.5, -4.5)),
        Preset("electronic", "Electronic", doubleArrayOf(4.5, 4.0, 1.5, 0.0, -2.0, 2.0, 1.0, 1.5, 4.5, 5.0)),
        Preset("hiphop", "Hip-Hop", doubleArrayOf(5.0, 4.0, 1.5, 3.0, -1.0, -1.0, 1.5, -0.5, 2.0, 3.0)),
        Preset("jazz", "Jazz", doubleArrayOf(4.0, 3.0, 1.5, 2.0, -1.5, -1.5, 0.0, 1.5, 3.0, 3.5)),
        Preset("loudness", "Loudness", doubleArrayOf(6.0, 4.0, 0.0, 0.0, -2.0, 0.0, -1.0, -5.0, 5.0, 1.0)),
        Preset("lounge", "Lounge", doubleArrayOf(-3.0, -1.5, -0.5, 1.5, 4.0, 2.5, 0.0, -1.5, 2.0, 1.0)),
        Preset("piano", "Piano", doubleArrayOf(3.0, 2.0, 0.0, 2.5, 3.0, 1.5, 3.5, 4.5, 3.0, 3.5)),
        Preset("pop", "Pop", doubleArrayOf(-1.5, -1.0, 0.0, 2.0, 4.0, 4.0, 2.0, 0.0, -1.0, -1.5)),
        Preset("rnb", "R&B", doubleArrayOf(2.5, 7.0, 5.5, 1.5, -2.5, -1.5, 2.5, 3.0, 3.0, 3.5)),
        Preset("rock", "Rock", doubleArrayOf(5.0, 4.0, 3.0, 1.5, -0.5, -1.0, 0.5, 2.5, 3.5, 4.5)),
        Preset("small_speakers", "Small Speakers", doubleArrayOf(5.5, 4.0, 3.5, 2.5, 1.0, 0.0, -1.0, -2.0, -3.5, -4.0)),
        Preset("spoken", "Spoken Word", doubleArrayOf(-3.5, -0.5, 0.0, 0.5, 3.5, 4.5, 5.0, 4.0, 2.5, 0.0)),
        Preset("treble_boost", "Treble Booster", doubleArrayOf(0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 2.5, 3.5, 4.5, 5.5)),
        Preset("treble_cut", "Treble Reducer", doubleArrayOf(0.0, 0.0, 0.0, 0.0, 0.0, -1.0, -2.5, -3.5, -4.5, -5.5)),
        Preset("vocal", "Vocal Booster", doubleArrayOf(-1.5, -3.0, -3.0, 1.5, 3.5, 3.5, 3.0, 1.5, 0.0, -1.5)),
    )
}
