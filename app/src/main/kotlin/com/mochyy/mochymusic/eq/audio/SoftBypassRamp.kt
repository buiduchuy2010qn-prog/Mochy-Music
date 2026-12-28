package com.mochyy.mochymusic.eq.audio

import kotlin.math.PI
import kotlin.math.cos

/**
 * Click-free raised-cosine soft-bypass ramp (0 -> 1 -> 0).
 *
 * Uses a half-cosine S-curve `0.5 * (1 - cos(pi * t))` whose first derivative is zero at both
 * endpoints, eliminating step clicks and zipper noise when toggling any Audio Lab effect mid-song.
 */
class SoftBypassRamp(private val durationSeconds: Float = 0.12f) {

    private var position = 0f
    private var step = 1f

    fun configure(sampleRate: Int) {
        val frames = (sampleRate * durationSeconds).coerceAtLeast(1f)
        step = 1f / frames
    }

    /** Immediately settles to [enabled] (used on track changes / seeks so playback never fades in late). */
    fun snap(enabled: Boolean) {
        position = if (enabled) 1f else 0f
    }

    /** True when the effect is off and completely settled at 0 gain (safe for zero-CPU passthrough). */
    fun isSettledOff(targetEnabled: Boolean): Boolean = !targetEnabled && position <= 0f

    /** Advances one frame toward [targetEnabled] and returns the smooth raised-cosine wet gain in 0..1. */
    fun next(targetEnabled: Boolean): Float {
        if (targetEnabled) {
            if (position < 1f) {
                position = minOf(1f, position + step)
            }
        } else {
            if (position > 0f) {
                position = maxOf(0f, position - step)
            }
        }
        return when {
            position <= 0f -> 0f
            position >= 1f -> 1f
            else -> (0.5 * (1.0 - cos(PI * position))).toFloat()
        }
    }

    /** Current raised-cosine gain without advancing. */
    val gain: Float
        get() = when {
            position <= 0f -> 0f
            position >= 1f -> 1f
            else -> (0.5 * (1.0 - cos(PI * position))).toFloat()
        }
}
