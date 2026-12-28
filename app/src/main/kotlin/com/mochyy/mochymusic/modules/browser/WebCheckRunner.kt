package com.mochyy.mochymusic.modules.browser

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.mochyy.mochymusic.module.WebCheck
import com.mochyy.mochymusic.modules.MochyUserAgent
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject
import timber.log.Timber
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

/**
 * Hiển thị trang xác minh chính thức của dịch vụ (ví dụ Monochrome) trong một thẻ WebView trực quan
 * ngay khi người dùng đang mở ứng dụng để người dùng tự hoàn tất xác nhận.
 * Không chạy ngầm hoặc ẩn khi không có màn hình hiển thị.
 */
object WebCheckRunner {
    private const val TimeoutMs = 90_000L
    private const val PollMs = 400L

    const val CardWidthDp = 300
    const val CardHeightDp = 65

    class Running(val check: WebCheck, val view: WebView) {
        var visible by mutableStateOf(true)
            internal set
    }

    private val current = MutableStateFlow<Running?>(null)
    val running: StateFlow<Running?> = current.asStateFlow()

    @Volatile
    private var screens = 0

    private val main = Handler(Looper.getMainLooper())
    private val oneAtATime = Any()
    @Volatile
    private var activeFuture: CompletableFuture<String?>? = null

    fun screenShowing(showing: Boolean) {
        screens = (screens + if (showing) 1 else -1).coerceAtLeast(0)
        if (screens == 0) {
            activeFuture?.complete(null)
        }
    }

    fun dismiss() {
        activeFuture?.complete(null)
    }

    /** Chỉ mở xác minh khi màn hình đang hiển thị cho người dùng tương tác trực tiếp; không bao giờ gọi từ main thread. */
    fun run(context: Context, check: WebCheck): String? {
        if (Looper.myLooper() == Looper.getMainLooper() || !check.url.startsWith("https://")) return null
        if (screens <= 0) return null
        synchronized(oneAtATime) {
            if (screens <= 0) return null
            val token = CompletableFuture<String?>()
            activeFuture = token
            main.post { start(context.applicationContext, check, token) }
            val result = runCatching { token.get(TimeoutMs, TimeUnit.MILLISECONDS) }.getOrNull()
            activeFuture = null
            main.post(::finish)
            Timber.tag(Tag).i("%s check %s", check.site, if (result != null) "completed" else "cancelled/timed out")
            return result
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun start(context: Context, check: WebCheck, token: CompletableFuture<String?>) {
        if (screens <= 0) {
            token.complete(null)
            return
        }
        val view = runCatching { WebView(context) }.getOrNull()
        if (view == null) {
            token.complete(null)
            return
        }
        view.settings.javaScriptEnabled = true
        view.settings.domStorageEnabled = true
        view.settings.userAgentString = "${view.settings.userAgentString} ${MochyUserAgent.token}"
        view.setBackgroundColor(Color.TRANSPARENT)
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, true)
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.isForMainFrame
        }

        val running = Running(check, view)
        current.value = running
        view.loadUrl(check.url)
        poll(running, token, SystemClock.elapsedRealtime())
    }

    private fun poll(running: Running, token: CompletableFuture<String?>, startedAt: Long) {
        if (token.isDone || current.value !== running) return
        if (screens <= 0) {
            token.complete(null)
            return
        }
        running.view.evaluateJavascript(readScript(running.check.tokenField)) { result ->
            val reading = runCatching { JSONArray(result) }.getOrNull()
            val found = reading?.optString(0).orEmpty()
            if (found.isNotEmpty()) {
                token.complete(found)
                return@evaluateJavascript
            }
            if (SystemClock.elapsedRealtime() - startedAt >= TimeoutMs) {
                token.complete(null)
                return@evaluateJavascript
            }
            main.postDelayed({ poll(running, token, startedAt) }, PollMs)
        }
    }

    private fun readScript(field: String): String {
        val name = JSONObject.quote(field)
        return "(function(){var f=document.getElementsByName($name)[0];return [f?f.value:''];})()"
    }

    private fun finish() {
        val running = current.value ?: return
        current.value = null
        main.postDelayed({
            (running.view.parent as? ViewGroup)?.removeView(running.view)
            running.view.destroy()
        }, 300)
    }

    private const val Tag = "WebCheck"
}
