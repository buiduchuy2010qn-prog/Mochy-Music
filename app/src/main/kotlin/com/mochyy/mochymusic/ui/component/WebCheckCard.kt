package com.mochyy.mochymusic.ui.component

import android.view.ViewGroup
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.mochyy.mochymusic.R
import com.mochyy.mochymusic.modules.browser.WebCheckRunner
import com.mochyy.mochymusic.ui.utils.stableSystemBars

private val CardFill = Color(0xF0141416)
private val CardBorder = Color(0x28FFFFFF)
private val CardShape = RoundedCornerShape(26.dp)

/** Thẻ nổi xác minh trực quan cho người dùng khi nguồn nhạc (ví dụ Monochrome) yêu cầu kiểm tra phiên. */
@Composable
fun WebCheckCardHost() {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        var started = false
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> if (!started) {
                    started = true
                    WebCheckRunner.screenShowing(true)
                }
                Lifecycle.Event.ON_STOP -> if (started) {
                    started = false
                    WebCheckRunner.screenShowing(false)
                }
                else -> Unit
            }
        }
        if (lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) {
            started = true
            WebCheckRunner.screenShowing(true)
        }
        lifecycle.addObserver(observer)
        onDispose {
            lifecycle.removeObserver(observer)
            if (started) WebCheckRunner.screenShowing(false)
        }
    }
    val running by WebCheckRunner.running.collectAsState()
    val check = running ?: return
    val top = WindowInsets.stableSystemBars.asPaddingValues().calculateTopPadding()

    Box(Modifier.fillMaxSize()) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = top + 10.dp, start = 14.dp, end = 14.dp)
                .widthIn(max = 360.dp)
                .clip(CardShape)
                .background(CardFill)
                .border(1.dp, CardBorder, CardShape)
                .padding(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 14.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = stringResource(R.string.web_check_title, check.check.site),
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                )
                Text(
                    text = stringResource(R.string.web_check_close),
                    color = Color.White.copy(alpha = 0.65f),
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.sp,
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { WebCheckRunner.dismiss() }
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                )
            }
            Text(
                text = stringResource(R.string.web_check_body, check.check.site),
                color = Color.White.copy(alpha = 0.72f),
                fontSize = 13.sp,
                modifier = Modifier.fillMaxWidth(),
            )
            key(check) {
                AndroidView(
                    factory = {
                        (check.view.parent as? ViewGroup)?.removeView(check.view)
                        check.view
                    },
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .size(WebCheckRunner.CardWidthDp.dp, WebCheckRunner.CardHeightDp.dp),
                )
            }
        }
    }
}
