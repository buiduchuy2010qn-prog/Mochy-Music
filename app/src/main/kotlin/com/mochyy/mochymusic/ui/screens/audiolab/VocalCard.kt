// Dynamic Vocal Enhancer card on Audio FX: split-band presence lift, body warmth, and sibilance guard

package com.mochyy.mochymusic.ui.screens.audiolab

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mochyy.mochymusic.R
import com.mochyy.mochymusic.eq.AudioFxService
import com.mochyy.mochymusic.eq.VocalSettings
import com.mochyy.mochymusic.eq.audio.AudioTap
import com.mochyy.mochymusic.ui.theme.InterFontFamily
import com.mochyy.mochymusic.viewmodels.AudioLabViewModel
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.roundToInt
import kotlin.math.sin

private data class VocalPreset(
    val key: String,
    val clarity: Float,
    val warmth: Float,
    val deEss: Float,
)

private val VocalPresets = listOf(
    VocalPreset("natural", clarity = 0.45f, warmth = 0.25f, deEss = 0.45f),
    VocalPreset("ballad", clarity = 0.65f, warmth = 0.55f, deEss = 0.60f),
    VocalPreset("crisp", clarity = 0.85f, warmth = 0.20f, deEss = 0.75f),
)

@Composable
internal fun VocalCard(viewModel: AudioLabViewModel) {
    val vocal by viewModel.vocal.collectAsState()
    val selectedPreset = VocalPresets.firstOrNull {
        vocal.clarity == it.clarity && vocal.warmth == it.warmth && vocal.deEss == it.deEss
    }?.key

    EffectCard(
        picture = { VocalPicture(vocal, viewModel.fx) },
        header = {
            LabToggleRow(
                title = stringResource(R.string.fx_vocal_title),
                subtitle = stringResource(R.string.fx_vocal_sub),
                checked = vocal.enabled,
                onCheckedChange = { on -> viewModel.updateVocal { it.copy(enabled = on) } },
            )
        },
        expanded = vocal.enabled,
        options = {
            LabChips(
                chips = listOf(
                    LabChip("natural", stringResource(R.string.fx_vocal_natural)),
                    LabChip("ballad", stringResource(R.string.fx_vocal_ballad)),
                    LabChip("crisp", stringResource(R.string.fx_vocal_crisp)),
                ),
                selectedKey = selectedPreset,
                onSelect = { key ->
                    VocalPresets.firstOrNull { it.key == key }?.let { p ->
                        viewModel.updateVocal { it.copy(clarity = p.clarity, warmth = p.warmth, deEss = p.deEss) }
                    }
                },
            )
            Spacer(Modifier.height(10.dp))
            LabPanel {
                LabSlider(
                    label = stringResource(R.string.fx_vocal_clarity),
                    valueText = pct(vocal.clarity),
                    value = vocal.clarity,
                    onValueChange = { v -> viewModel.updateVocal { it.copy(clarity = (v * 100).roundToInt() / 100f) } },
                    valueRange = 0f..1f,
                )
                LabSlider(
                    label = stringResource(R.string.fx_vocal_warmth),
                    valueText = pct(vocal.warmth),
                    value = vocal.warmth,
                    onValueChange = { v -> viewModel.updateVocal { it.copy(warmth = (v * 100).roundToInt() / 100f) } },
                    valueRange = 0f..1f,
                )
                LabSlider(
                    label = stringResource(R.string.fx_vocal_deess),
                    valueText = pct(vocal.deEss),
                    value = vocal.deEss,
                    onValueChange = { v -> viewModel.updateVocal { it.copy(deEss = (v * 100).roundToInt() / 100f) } },
                    valueRange = 0f..1f,
                )
                Text(
                    stringResource(R.string.fx_vocal_note),
                    fontFamily = InterFontFamily,
                    fontSize = 12.sp,
                    lineHeight = 16.sp,
                    color = LabColors.Secondary,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
        },
    )
}

@Composable
private fun VocalPicture(settings: VocalSettings, fx: AudioFxService) {
    val on by animateFloatAsState(if (settings.enabled) 1f else 0f, tween(350), label = "vocalOn")
    PictureCanvas { t, clock ->
        val w = size.width
        val h = size.height
        val cy = h * 0.54f
        val live = AudioTap.isLive
        val liveBoost = if (live && settings.enabled) (fx.vocalBoostDb / 5.5f).coerceIn(0f, 1f) else settings.clarity * on
        val liveDeEss = if (live && settings.enabled) (-fx.vocalDeEssDb / 5.5f).coerceIn(0f, 1f) else 0f

        // Subtle baseline & frequency axis markers (warmth | presence | de-ess)
        drawLine(
            color = LabColors.StageLine,
            start = Offset(w * 0.08f, cy),
            end = Offset(w * 0.92f, cy),
            strokeWidth = 1.dp.toPx(),
        )

        val steps = 64
        val basePath = Path()
        val vocalPath = Path()
        for (i in 0..steps) {
            val u = i.toFloat() / steps
            val x = w * (0.08f + 0.84f * u)
            // Gaussian envelopes for warmth (~0.24), vocal presence (~0.52), sibilance guard (~0.78)
            val envWarm = exp(-((u - 0.24f) / 0.11f).let { it * it })
            val envMid = exp(-((u - 0.52f) / 0.14f).let { it * it })
            val envSib = exp(-((u - 0.78f) / 0.08f).let { it * it })

            val motion = if (live) 0.55f + 0.45f * clock.level.level * 3f else 0.75f
            val wave = sin((u * 3.5f - t * 1.4f) * PI.toFloat()) * h * 0.07f * motion

            val baseY = cy + wave * (0.5f + 0.5f * envMid)
            val lift = (envWarm * settings.warmth * 0.35f + envMid * (0.35f + 0.65f * liveBoost) * settings.clarity) * h * 0.36f * on
            val sibDip = envSib * (0.25f * settings.deEss + 0.75f * liveDeEss) * h * 0.18f * on
            val enhancedY = cy - lift + sibDip + wave * (0.45f + 0.55f * envMid)

            if (i == 0) {
                basePath.moveTo(x, baseY)
                vocalPath.moveTo(x, enhancedY)
            } else {
                basePath.lineTo(x, baseY)
                vocalPath.lineTo(x, enhancedY)
            }
        }

        drawPath(
            path = basePath,
            color = Color.White.copy(alpha = 0.20f),
            style = Stroke(width = 1.4.dp.toPx(), cap = StrokeCap.Round),
        )
        drawPath(
            path = vocalPath,
            color = Color.White.copy(alpha = 0.35f + 0.60f * on),
            style = Stroke(width = (1.6f + 0.9f * on).dp.toPx(), cap = StrokeCap.Round),
        )

        // Centered focus marker for the lead vocal presence band
        val focusX = w * (0.08f + 0.84f * 0.52f)
        val focusY = cy - (0.35f + 0.65f * liveBoost) * settings.clarity * h * 0.36f * on
        drawCircle(
            color = Color.White.copy(alpha = 0.25f + 0.70f * on),
            radius = (3.5f + 1.5f * liveBoost).dp.toPx(),
            center = Offset(focusX, focusY),
        )
    }
}
