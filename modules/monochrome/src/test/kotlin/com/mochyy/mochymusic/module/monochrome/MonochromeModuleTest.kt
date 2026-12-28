package com.mochyy.mochymusic.module.monochrome

import com.mochyy.mochymusic.module.AccountState
import com.mochyy.mochymusic.module.HttpRequest
import com.mochyy.mochymusic.module.HttpResponse
import com.mochyy.mochymusic.module.ModuleHost
import com.mochyy.mochymusic.module.ModuleStorage
import com.mochyy.mochymusic.module.ResolveResult
import com.mochyy.mochymusic.module.ServerProblem
import com.mochyy.mochymusic.module.StreamFormat
import com.mochyy.mochymusic.module.TrackQuery
import com.mochyy.mochymusic.module.WebCheck
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.net.SocketTimeoutException
import java.util.Base64
import kotlin.io.path.createTempDirectory

/** Unit tests for MonochromeModule v3.0 (Conductor v2, session check, failover, HiFi/Relay, Vietnamese matching). */
class MonochromeModuleTest {

    private fun resource(name: String): String =
        requireNotNull(javaClass.classLoader?.getResource(name)) { "missing fixture $name" }.readText()

    private class FakeHost(
        val routes: (HttpRequest) -> HttpResponse,
        val checkToken: () -> String? = { "turnstile-ok-token" },
    ) : ModuleHost {
        val requests = ArrayList<HttpRequest>()
        val checks = ArrayList<WebCheck>()
        override val storage = object : ModuleStorage {
            val map = HashMap<String, String>()
            override fun get(key: String) = map[key]
            override fun set(key: String, value: String?) {
                if (value == null) map.remove(key) else map[key] = value
            }
        }
        override fun http(request: HttpRequest): HttpResponse {
            requests += request
            return routes(request)
        }
        override fun log(message: String) = Unit
        override val folder: File = createTempDirectory("monochrome").toFile()
        override fun webCheck(check: WebCheck): String? {
            checks += check
            return checkToken()
        }
        override val userAgent: String = "Mochy/12.3.7 (Android 14)"
    }

    private fun module(
        checkToken: () -> String? = { "turnstile-ok-token" },
        routes: (HttpRequest) -> HttpResponse? = { null },
    ): Pair<MonochromeModule, FakeHost> {
        val futureExp = (System.currentTimeMillis() / 1000L) + 7_200L
        val host = FakeHost(
            routes = { request ->
                routes(request) ?: when {
                    request.url == "https://conductor.monochrome.st/session" ->
                        HttpResponse(200, """{"session":"sess-abc","expires":$futureExp}""".toByteArray())
                    request.url.startsWith("https://conductor.monochrome.st/catalog/search/tracks?") ->
                        HttpResponse(200, resource("search_eastside_conductor.json").toByteArray())
                    request.url.startsWith("https://conductor.monochrome.st/v2/play/") ->
                        HttpResponse(200, """{"url":"https://cdn.monochrome.st/audio/eastside.flac","rid":"rid-1"}""".toByteArray())
                    request.url.startsWith("https://conductor.monochrome.st/v2/report/") ->
                        HttpResponse(204, ByteArray(0))
                    request.url == "https://cdn.monochrome.st/audio/eastside.flac" ->
                        HttpResponse(206, eastsideHead)
                    else -> HttpResponse(404, ByteArray(0))
                }
            },
            checkToken = checkToken,
        )
        val mod = MonochromeModule().apply {
            runReport = { block -> block() }
            attach(host)
        }
        return mod to host
    }

    // Real first 42 bytes of a 44.1 kHz / 16-bit FLAC STREAMINFO header
    private val eastsideHead = byteArrayOf(
        0x66, 0x4c, 0x61, 0x43, 0x00, 0x00, 0x00, 0x22, 0x04, 0x80.toByte(), 0x04, 0x80.toByte(), 0x00, 0x00, 0x0e, 0x00,
        0x11, 0x2d, 0x0a, 0xc4.toByte(), 0x42, 0xf0.toByte(), 0x00, 0x74, 0xf3.toByte(), 0xbf.toByte(), 0xdc.toByte(), 0xee.toByte(),
        0xc0.toByte(), 0x89.toByte(), 0xf2.toByte(), 0x89.toByte(), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    )

    private val eastside = TrackQuery("Eastside", listOf("benny blanco", "Halsey", "Khalid"), durationMs = 173_000)

    @Test
    fun `conductor v2 resolves lossless FLAC with session check and reports playback`() = runBlocking {
        val (module, host) = module()
        val stream = (module.resolve(eastside, emptyMap()) as ResolveResult.Found).stream

        assertEquals("https://cdn.monochrome.st/audio/eastside.flac", stream.url)
        assertEquals(StreamFormat.Progressive, stream.format)
        assertNull(stream.drm)
        assertEquals("FLAC", stream.qualityLabel)
        assertEquals("FLAC", stream.codec)
        assertEquals(44_100, stream.sampleRateHz)
        assertEquals(1, host.checks.size)
        assertTrue(host.requests.any { "/v2/play/" in it.url && "s=sess-abc" in it.url })
        assertTrue(host.requests.any { "/v2/report/rid-1" in it.url && it.method == "POST" })
    }

    @Test
    fun `conductor v2 fails over using failed=rid when first CDN stream is not FLAC`() = runBlocking {
        val (module, host) = module { req ->
            when {
                "/v2/play/" in req.url && "failed=bad-rid" in req.url ->
                    HttpResponse(200, """{"url":"https://cdn.monochrome.st/audio/good.flac","rid":"good-rid"}""".toByteArray())
                "/v2/play/" in req.url ->
                    HttpResponse(200, """{"url":"https://cdn.monochrome.st/audio/broken.mp3","rid":"bad-rid"}""".toByteArray())
                req.url == "https://cdn.monochrome.st/audio/broken.mp3" ->
                    HttpResponse(200, "ID3notflac".toByteArray())
                req.url == "https://cdn.monochrome.st/audio/good.flac" ->
                    HttpResponse(206, eastsideHead)
                else -> null
            }
        }

        val stream = (module.resolve(eastside, emptyMap()) as ResolveResult.Found).stream
        assertEquals("https://cdn.monochrome.st/audio/good.flac", stream.url)
        assertTrue(host.requests.any { "/v2/report/bad-rid" in it.url })
        assertTrue(host.requests.any { "/v2/report/good-rid" in it.url })
    }

    @Test
    fun `returns unavailable cleanly when user dismisses web check`() = runBlocking {
        val (module, host) = module(checkToken = { null })
        val result = module.resolve(eastside, emptyMap())
        assertTrue(result is ResolveResult.Unavailable)
        assertEquals(1, host.checks.size)
    }

    @Test
    fun `respects 429 retry-after cooldown without hammering server`() = runBlocking {
        var playCalls = 0
        val (module, _) = module { req ->
            if ("/v2/play/" in req.url) {
                playCalls++
                HttpResponse(429, """{"retryAfter":12}""".toByteArray(), mapOf("retry-after" to "12"))
            } else null
        }

        val first = module.resolve(eastside, emptyMap())
        assertTrue(first is ResolveResult.Unavailable)
        val second = module.resolve(eastside, emptyMap())
        assertTrue(second is ResolveResult.Unavailable)
        assertEquals(1, playCalls)
    }

    @Test
    fun `a song not in catalog is remembered as a miss`() = runBlocking {
        val (module, host) = module { req ->
            if ("/catalog/search/tracks?" in req.url) HttpResponse(200, """{"tracks":[]}""".toByteArray()) else null
        }
        val missing = TrackQuery("Never Recorded Anywhere", listOf("Nobody"), durationMs = 180_000)
        assertTrue(module.resolve(missing, emptyMap()) is ResolveResult.NotFound)
        val afterFirst = host.requests.size
        assertTrue(module.resolve(missing, emptyMap()) is ResolveResult.NotFound)
        assertEquals(afterFirst, host.requests.size)
    }

    @Test
    fun `matches Vietnamese YouTube MV titles and tries second ranked candidate when first has no FLAC`() = runBlocking {
        val vnJson = """
            {
              "tracks": [
                {
                  "trackId": "vn-no-flac",
                  "title": "Kho Báu",
                  "artistNames": ["(S)TRONG", "Trọng Hiếu"],
                  "duration": 197000,
                  "playable": true
                },
                {
                  "trackId": "vn-flac-ok",
                  "title": "Kho Báu",
                  "artistNames": ["(S)TRONG", "Trọng Hiếu"],
                  "duration": 196753,
                  "playable": true
                }
              ]
            }
        """.trimIndent()
        val (module, host) = module { req ->
            when {
                "/catalog/search/tracks?" in req.url -> HttpResponse(200, vnJson.toByteArray())
                "/v2/play/vn-no-flac" in req.url -> HttpResponse(404, ByteArray(0))
                "/v2/play/vn-flac-ok" in req.url ->
                    HttpResponse(200, """{"url":"https://cdn.monochrome.st/audio/khobau.flac","rid":"vn-1"}""".toByteArray())
                req.url == "https://cdn.monochrome.st/audio/khobau.flac" -> HttpResponse(206, eastsideHead)
                else -> null
            }
        }

        val ytVnTrack = TrackQuery(
            title = "(S)TRONG Trọng Hiếu - Kho Báu | Official Music Video",
            artists = listOf("Trong Hieu Official"),
            durationMs = 197_000,
        )
        val found = module.resolve(ytVnTrack, emptyMap()) as ResolveResult.Found
        assertEquals("https://cdn.monochrome.st/audio/khobau.flac", found.stream.url)
        assertEquals("vn-flac-ok", found.stream.matched.id)
        // Artist noise word "Official" was stripped from search query
        val searchUrl = host.requests.first { "/catalog/search/tracks?" in it.url }.url
        assertFalse(searchUrl.lowercase().contains("official"))
    }

    @Test
    fun `custom HiFi server with base64 JSON manifest still resolves FLAC cleanly`() = runBlocking {
        val manifestB64 = Base64.getEncoder().encodeToString(
            """{"mimeType":"audio/flac","urls":["https://stream.hifi.example/eastside.flac"]}""".toByteArray(),
        )
        val hifiSearch = """
            {
              "data": {
                "items": [
                  {
                    "id": "9911",
                    "title": "Eastside",
                    "artists": [{"name": "benny blanco"}, {"name": "Halsey"}, {"name": "Khalid"}],
                    "duration": 173,
                    "allowStreaming": true
                  }
                ]
              }
            }
        """.trimIndent()
        val (module, _) = module { req ->
            when {
                req.url.startsWith("https://my-hifi.example/search/?s=") -> HttpResponse(200, hifiSearch.toByteArray())
                req.url.startsWith("https://my-hifi.example/track/?id=9911") ->
                    HttpResponse(200, """{"data":{"manifest":"$manifestB64"}}""".toByteArray())
                req.url == "https://stream.hifi.example/eastside.flac" -> HttpResponse(206, eastsideHead)
                else -> null
            }
        }

        assertNull(module.addServer("https://my-hifi.example"))
        val found = module.resolve(eastside, emptyMap()) as ResolveResult.Found
        assertEquals("https://stream.hifi.example/eastside.flac", found.stream.url)
    }

    @Test
    fun `a relay server is added and streams from its X-Relay-Stream link`() = runBlocking {
        val relaySearch = """{"data":[{"id":"r1","title":"Eastside","artist":"benny blanco&Halsey&Khalid","duration":173}]}"""
        val (module, _) = module { req ->
            when {
                req.url.startsWith("https://relay.example/search?") && req.headers["X-Relay-Client"] == "relay/2" ->
                    HttpResponse(200, relaySearch.toByteArray())
                req.url == "https://relay.example/s/r1?q=flac" ->
                    HttpResponse(200, eastsideHead, mapOf("x-relay-stream" to "https://relay.example/file/r1.flac"))
                else -> null
            }
        }
        assertNull(module.addServer("https://relay.example"))
        assertEquals(ServerProblem.AlreadyAdded, module.addServer("https://relay.example"))
        val found = module.resolve(eastside, emptyMap()) as ResolveResult.Found
        assertEquals("https://relay.example/file/r1.flac", found.stream.url)
    }

    @Test
    fun `a 24-bit 96 kHz file reads as Hi-Res`() {
        val hiResHead = byteArrayOf(
            0x66, 0x4c, 0x61, 0x43, 0x00, 0x00, 0x00, 0x22,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
            // 96000 = 0x17700 -> top 20 bits: 0x17, 0x70, 0x0_ ; channels-1=1 (001), bits-1=23 (10111)
            0x17, 0x70, 0x03, 0x70,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        )
        val info = MonochromeModule().flacInfo(hiResHead)!!
        assertEquals(96_000, info.sampleRate)
        assertEquals(24, info.bitsPerSample)
        assertTrue(info.hiRes)
        assertEquals("Hi-Res FLAC", info.shortLabel)
        assertEquals("Hi-Res FLAC · 24-bit / 96 kHz", info.label)
    }

    @Test
    fun `fails fast on timeout and marks server down`() = runBlocking {
        var attempts = 0
        val (module, _) = module { req ->
            if ("/catalog/search/tracks?" in req.url) {
                attempts++
                throw SocketTimeoutException("timed out")
            }
            null
        }
        val res = module.resolve(eastside, emptyMap())
        assertTrue(res is ResolveResult.Unavailable)
        assertEquals(1, attempts)
        assertTrue(module.accountState() is AccountState.Expired)
    }
}
