package com.mochyy.mochymusic.modules

import android.os.Build
import com.mochyy.mochymusic.BuildConfig

// Định danh ứng dụng gửi tới máy chủ các module thay vì giả danh trình duyệt
object MochyUserAgent {
    val token: String by lazy { "Mochy/${BuildConfig.VERSION_NAME.substringBefore(" build#").trim()}" }

    val value: String by lazy { "$token (Android ${Build.VERSION.RELEASE})" }
}
