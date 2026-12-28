package com.mochyy.mochymusic.eq

import com.mochyy.mochymusic.eq.audio.EightDParams
import com.mochyy.mochymusic.eq.audio.LoudnessParams
import com.mochyy.mochymusic.eq.audio.ReplayGainParams
import com.mochyy.mochymusic.eq.audio.ReverbParams
import com.mochyy.mochymusic.eq.audio.SpatialParams
import com.mochyy.mochymusic.eq.audio.VocalParams
import com.mochyy.mochymusic.eq.audio.VolumeCurve
import javax.inject.Inject
import javax.inject.Singleton

/** the audio fx settings every player's effects read at the start of each buffer */
@Singleton
class AudioFxService @Inject constructor() {
    @Volatile
    var eightD: EightDParams = EightDParams()

    @Volatile
    var reverb: ReverbParams = ReverbParams()

    @Volatile
    var loudness: LoudnessParams = LoudnessParams()

    @Volatile
    var vocal: VocalParams = VocalParams()

    @Volatile
    var spatial: SpatialParams = SpatialParams()

    /** normalized effective listening volume (0..1) from Android STREAM_MUSIC × player volume, for ISO 226 Adaptive Loudness */
    @Volatile
    var playbackVolume: Float = 1f

    /** replaced, never mutated: the sink notices a new curve by identity */
    @Volatile
    var volumeCurve: VolumeCurve = VolumeCurve()

    /** "even out songs": youtube's loudness numbers, or a file's own replaygain */
    @Volatile
    var normalize: Boolean = true

    @Volatile
    var replayGain: ReplayGainParams = ReplayGainParams()

    /** how much the loudness stage is pulling peaks down right now, in db (0 or less), for the meter */
    @Volatile
    var loudnessReductionDb: Float = 0f

    /** live ISO 226 adaptive bass boost currently active (0 or greater, in dB) */
    @Volatile
    var adaptiveBassBoostDb: Float = 0f

    /** live dynamic vocal presence boost (dB) and sibilance guard reduction (<= 0 dB), for UI visualizers */
    @Volatile
    var vocalBoostDb: Float = 0f

    @Volatile
    var vocalDeEssDb: Float = 0f
}
