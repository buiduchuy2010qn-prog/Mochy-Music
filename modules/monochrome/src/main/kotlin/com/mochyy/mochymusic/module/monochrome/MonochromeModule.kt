package com.mochyy.mochymusic.module.monochrome

import com.mochyy.mochymusic.module.AccountState
import com.mochyy.mochymusic.module.CatalogTrack
import com.mochyy.mochymusic.module.DiagnosticStep
import com.mochyy.mochymusic.module.HttpRequest
import com.mochyy.mochymusic.module.HttpResponse
import com.mochyy.mochymusic.module.MatchedTrack
import com.mochyy.mochymusic.module.ModuleChoice
import com.mochyy.mochymusic.module.ModuleHost
import com.mochyy.mochymusic.module.ModuleInfo
import com.mochyy.mochymusic.module.ModuleServer
import com.mochyy.mochymusic.module.NO_ACCOUNT_LABEL
import com.mochyy.mochymusic.module.ResolveResult
import com.mochyy.mochymusic.module.ServerListModule
import com.mochyy.mochymusic.module.ServerProblem
import com.mochyy.mochymusic.module.SignInSpec
import com.mochyy.mochymusic.module.SourceModule
import com.mochyy.mochymusic.module.SourceStream
import com.mochyy.mochymusic.module.StreamFormat
import com.mochyy.mochymusic.module.TrackMatcher
import com.mochyy.mochymusic.module.TrackQuery
import com.mochyy.mochymusic.module.WebCheck
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import java.io.InterruptedIOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.URI
import java.net.URLEncoder
import java.net.UnknownHostException
import java.util.Base64
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import kotlin.coroutines.cancellation.CancellationException

// Lossless FLAC từ Conductor v2 API của Monochrome, đồng thời tương thích máy chủ HiFi / Streamer / Relay do người dùng tự thêm
class MonochromeModule : SourceModule, ServerListModule {

    override val info = ModuleInfo(
        id = Id,
        name = "Monochrome",
        version = "3.0",
        description = "Nhạc Lossless FLAC 16-bit/24-bit cho mọi bài hát Monochrome (Conductor v2), không cần tài khoản, hỗ trợ đầy đủ Audio Lab & Audio Pass",
        sourceUrl = "https://github.com/monochrome-music/monochrome",
    )

    internal enum class Kind { Conductor, Streamer, HiFi, Relay }

    internal data class Server(val url: String, val kind: Kind, val name: String)

    private sealed interface OpenOutcome {
        class Opened(val url: String, val head: ByteArray) : OpenOutcome
        data object NoSession : OpenOutcome
        data object NotAvailable : OpenOutcome
        data object NotFlac : OpenOutcome
        class RateLimited(val retryAfterS: Long) : OpenOutcome
        data object Failed : OpenOutcome
    }

    private lateinit var host: ModuleHost
    private val json = Json { ignoreUnknownKeys = true }
    private val matches = ConcurrentHashMap<String, CatalogTrack>()
    private val misses = ConcurrentHashMap<String, Long>()
    private val rateLimitedUntil = ConcurrentHashMap<String, Long>()

    // Gửi báo cáo kết quả phát ở luồng phụ để không làm chậm lúc bắt đầu phát nhạc; unit test có thể chạy đồng bộ
    internal var runReport: (() -> Unit) -> Unit = { block ->
        thread(name = "MonochromeReport", isDaemon = true, block = block)
    }

    // Máy chủ người dùng tự thêm được ưu tiên thử trước máy chủ mặc định
    @Volatile
    private var added: List<Server> = emptyList()

    private val all: List<Server> get() = added + DefaultServer

    private val headers: Map<String, String> get() = mapOf("Accept" to "application/json", "User-Agent" to host.userAgent)
    private val streamHeaders: Map<String, String> get() = mapOf("User-Agent" to host.userAgent)
    private val pageHeaders: Map<String, String> get() = streamHeaders
    private val relayHeaders: Map<String, String> get() = headers + ("X-Relay-Client" to "relay/2")

    private class Session(val value: String, val expiresAt: Long)

    @Volatile
    private var session: Session? = null
    private val checkLock = Any()
    private var checking: CompletableFuture<Session?>? = null
    private var failedChecks = 0
    private var lastFailedAt = 0L

    override fun attach(host: ModuleHost) {
        this.host = host
        added = readServers()
        session = readSession()
    }

    override val signIn: SignInSpec? = null

    override val choices: List<ModuleChoice> = emptyList()

    override val servers: List<ModuleServer>
        get() = all.map { ModuleServer(it.url, it.name, builtIn = it == DefaultServer) }

    override fun accountState(): AccountState {
        val reasons = all.map { downReason(it) }
        val down = reasons.filterNotNull()
        return if (down.size == reasons.size) AccountState.Expired(down.first()) else AccountState.SignedIn(NO_ACCOUNT_LABEL)
    }

    override fun onSignInHeader(name: String, value: String, url: String): Boolean = false

    override suspend fun verifyAccount(): AccountState {
        val reachable = all.count { reachable(it) }
        return when {
            reachable == 0 -> accountState()
            all.size == 1 -> AccountState.SignedIn("$NO_ACCOUNT_LABEL · máy chủ phản hồi tốt")
            else -> AccountState.SignedIn("$NO_ACCOUNT_LABEL · $reachable/${all.size} máy chủ phản hồi tốt")
        }
    }

    override fun signOut() {
        matches.clear()
        misses.clear()
        forgetSession()
    }

    override suspend fun resolve(track: TrackQuery, picks: Map<String, String>): ResolveResult =
        diagnose(track, picks, Quiet)

    override suspend fun diagnose(track: TrackQuery, picks: Map<String, String>, report: (DiagnosticStep) -> Unit): ResolveResult {
        val usable = all.filter { downReason(it) == null }.ifEmpty { all }
        var result: ResolveResult = ResolveResult.NotFound("Không có trên Monochrome")
        for (server in usable) {
            result = resolveOn(server, track, report)
            if (result is ResolveResult.Found) return result
        }
        return result
    }

    private fun resolveOn(server: Server, track: TrackQuery, report: (DiagnosticStep) -> Unit): ResolveResult {
        val waitLeftS = rateLimitRemainingS(server.url)
        if (waitLeftS > 0L) {
            val reason = "${server.name} đang bận, thử lại sau ${waitLeftS}s"
            report(DiagnosticStep("Tìm bài hát", false, reason))
            return ResolveResult.Unavailable(reason)
        }

        val key = "${server.url}|${track.title}|${track.artists.joinToString(",")}"
        val missedAt = misses[key]
        if (missedAt != null && System.currentTimeMillis() - missedAt < MissMemoryMs) {
            report(DiagnosticStep("Tìm bài hát", false, "Không có trên ${server.name}"))
            return ResolveResult.NotFound("Không có trên Monochrome")
        }

        report(DiagnosticStep("Tìm bài hát", null, "Đang tìm trên ${server.name}…"))
        val cached = matches[key]
        val candidates: List<CatalogTrack> = if (cached != null) {
            listOf(cached)
        } else {
            val cleanArtist = track.artists.firstOrNull()?.let(TrackMatcher::cleanArtistName).orEmpty()
            val query = "$cleanArtist ${TrackMatcher.searchTitle(track)}".trim().ifEmpty { track.title.trim() }
            var response = try {
                host.httpWithRetry(searchRequest(server, query, SearchLimit, liveSession()?.value?.takeIf { needsSession(server) }))
            } catch (e: CancellationException) {
                throw e
            } catch (_: Throwable) {
                val reason = "${server.name} không phản hồi"
                report(DiagnosticStep("Tìm bài hát", false, reason))
                markDown(server.url, reason)
                return ResolveResult.Unavailable(reason)
            }
            if (response.code == 401 && server.kind == Kind.Conductor && needsSession(server)) {
                val held = sessionFor(report)
                if (held != null) {
                    response = host.httpRetryOrNull(searchRequest(server, query, SearchLimit, held)) ?: response
                    if (response.code == 401) {
                        forgetSession()
                        val fresh = sessionFor(report)
                        if (fresh != null) {
                            response = host.httpRetryOrNull(searchRequest(server, query, SearchLimit, fresh)) ?: response
                        }
                    }
                }
            }
            if (response.code == 429) {
                val waitS = recordRateLimit(server.url, response)
                val reason = "${server.name} đang bận, thử lại sau ${waitS}s"
                report(DiagnosticStep("Tìm bài hát", false, reason))
                return ResolveResult.Unavailable(reason)
            }
            if (!response.ok) {
                val reason = "${server.name} phản hồi ${response.code}"
                report(DiagnosticStep("Tìm bài hát", false, reason))
                return ResolveResult.Unavailable(reason)
            }
            clearDown(server.url)
            val ranked = TrackMatcher.ranked(track, tracksIn(server.kind, response.text))
            if (ranked.isEmpty()) {
                misses[key] = System.currentTimeMillis()
                report(DiagnosticStep("Tìm bài hát", false, "Không tìm thấy bản thu khớp với “${track.title}”"))
                return ResolveResult.NotFound("Không tìm thấy bản thu khớp trên Monochrome")
            }
            // Thử tối đa 3 bản ghi gần điểm nhất (single / album / deluxe) nếu bản đầu không có luồng FLAC
            val topScore = ranked.first().score
            ranked.filter { topScore - it.score <= 0.12f }.take(MaxMatchedCandidates).map { it.track }
        }

        var lastFailure: ResolveResult = ResolveResult.Unavailable("${server.name} không trả về luồng phát")
        for (candidate in candidates) {
            val outcome = openRow(server, candidate, track, report)
            if (outcome is ResolveResult.Found) {
                matches[key] = candidate
                return outcome
            }
            lastFailure = outcome
            // Dừng sớm nếu thiếu phiên xác minh hoặc đang bị giới hạn tốc độ
            if (outcome is ResolveResult.Unavailable &&
                (outcome.reason.contains("xác minh", ignoreCase = true) || outcome.reason.contains("bận", ignoreCase = true))
            ) {
                return outcome
            }
        }
        if (cached != null) matches.remove(key, cached)
        return lastFailure
    }

    private fun openRow(server: Server, found: CatalogTrack, track: TrackQuery, report: (DiagnosticStep) -> Unit): ResolveResult {
        report(DiagnosticStep("Tìm bài hát", true, "${found.title} · ${found.artist}"))
        report(DiagnosticStep("Luồng phát", null, "Đang mở luồng FLAC…"))

        val opened = when (val outcome = open(server, found.id, report)) {
            is OpenOutcome.Opened -> outcome
            OpenOutcome.NoSession -> {
                val reason = "Chưa hoàn tất xác minh nhanh của Monochrome"
                report(DiagnosticStep("Luồng phát", false, reason))
                return ResolveResult.Unavailable(reason)
            }
            OpenOutcome.NotAvailable -> {
                report(DiagnosticStep("Luồng phát", false, "Không có luồng Lossless trên ${server.name}"))
                return ResolveResult.NotFound("Không có luồng Lossless trên Monochrome")
            }
            OpenOutcome.NotFlac -> {
                report(DiagnosticStep("Luồng phát", false, "Không phải tệp FLAC"))
                return ResolveResult.Unavailable("Luồng phát của Monochrome không phải định dạng FLAC")
            }
            is OpenOutcome.RateLimited -> {
                val reason = "${server.name} đang bận, thử lại sau ${outcome.retryAfterS}s"
                report(DiagnosticStep("Luồng phát", false, reason))
                return ResolveResult.Unavailable(reason)
            }
            OpenOutcome.Failed -> {
                val reason = "${server.name} không trả về luồng phát"
                report(DiagnosticStep("Luồng phát", false, reason))
                return ResolveResult.Unavailable(reason)
            }
        }

        val info = flacInfo(opened.head)
        if (info == null) {
            report(DiagnosticStep("Luồng phát", false, "Không phải tệp FLAC"))
            return ResolveResult.Unavailable("Luồng phát của Monochrome không phải định dạng FLAC")
        }
        report(DiagnosticStep("Luồng phát", true, info.label))

        return ResolveResult.Found(
            SourceStream(
                url = opened.url,
                format = StreamFormat.Progressive,
                headers = streamHeaders,
                sourceLabel = "Monochrome",
                qualityLabel = info.shortLabel,
                codec = "FLAC",
                sampleRateHz = info.sampleRate,
                matched = MatchedTrack(
                    id = found.id,
                    title = found.title,
                    artist = found.artist,
                    album = found.album,
                    durationMs = found.durationMs,
                    confidence = TrackMatcher.score(track, found),
                ),
            )
        )
    }

    private fun open(server: Server, id: String, report: (DiagnosticStep) -> Unit): OpenOutcome = when (server.kind) {
        Kind.Conductor -> openConductor(server, id, report)
        Kind.Streamer -> openStreamer(server, id, report)
        Kind.HiFi -> openHiFi(server, id)
        Kind.Relay -> {
            val response = host.httpRetryOrNull(HttpRequest("${server.url}/s/${enc(id)}?q=flac", headers = relayHeaders + HeadRange))
                ?.takeIf { it.ok }
            val link = response?.header("X-Relay-Stream")?.takeIf { it.startsWith("${originOf(server.url)}/") }
            if (response != null && link != null) OpenOutcome.Opened(link, response.body) else OpenOutcome.Failed
        }
    }

    // Conductor v2: gọi /v2/play để lấy link FLAC ngắn hạn, kiểm tra header fLaC, báo cáo và failover qua failed={rid} tối đa 3 lần
    private fun openConductor(server: Server, id: String, report: (DiagnosticStep) -> Unit): OpenOutcome {
        val gated = needsSession(server)
        var held = if (gated) sessionFor(report) ?: return OpenOutcome.NoSession else null
        var renewed = false
        var failedRid: String? = null
        var sawNonFlac = false
        var attempt = 0
        while (attempt < MaxPlayAttempts) {
            val query = buildString {
                append("q=lossless")
                if (!failedRid.isNullOrEmpty()) append("&failed=").append(enc(failedRid))
            }
            val playUrl = withSession("${server.url}/v2/play/${enc(id)}?$query", held)
            val playResponse = host.httpOrNull(HttpRequest(playUrl, headers = headers)) ?: return OpenOutcome.Failed
            if (playResponse.code == 401 && gated && !renewed) {
                renewed = true
                forgetSession()
                held = sessionFor(report) ?: return OpenOutcome.NoSession
                continue
            }
            if (playResponse.code == 429) {
                return OpenOutcome.RateLimited(recordRateLimit(server.url, playResponse))
            }
            if (playResponse.code == 404) return OpenOutcome.NotAvailable
            if (!playResponse.ok) return OpenOutcome.Failed

            val root = runCatching { json.parseToJsonElement(playResponse.text) as? JsonObject }.getOrNull() ?: return OpenOutcome.Failed
            val rawAudioUrl = root.string("url")?.takeIf { it.isNotBlank() } ?: return OpenOutcome.Failed
            val audioUrl = resolveUrl(server.url, rawAudioUrl) ?: return OpenOutcome.Failed
            val rid = root.string("rid")?.takeIf { it.isNotBlank() }

            val startedAt = System.currentTimeMillis()
            val audio = host.httpOrNull(HttpRequest(audioUrl, headers = streamHeaders + HeadRange))
            val elapsedMs = (System.currentTimeMillis() - startedAt).coerceAtLeast(0L)

            if (audio?.code == 429) {
                val waitS = recordRateLimit(server.url, audio)
                if (rid != null) reportPlay(server, rid, ok = false, ms = elapsedMs, lossless = false)
                return OpenOutcome.RateLimited(waitS)
            }

            if (audio?.ok == true) {
                if (flacInfo(audio.body) != null) {
                    if (rid != null) reportPlay(server, rid, ok = true, ms = elapsedMs, lossless = true)
                    return OpenOutcome.Opened(audioUrl, audio.body)
                }
                sawNonFlac = true
            }

            if (rid != null) reportPlay(server, rid, ok = false, ms = elapsedMs, lossless = false)
            if (rid == null) break
            failedRid = rid
            attempt++
        }
        return if (sawNonFlac) OpenOutcome.NotFlac else OpenOutcome.Failed
    }

    private fun reportPlay(server: Server, rid: String, ok: Boolean, ms: Long, lossless: Boolean) {
        val url = "${server.url}/v2/report/${enc(rid)}"
        val payload = buildJsonObject {
            put("ok", ok)
            put("ms", ms)
            put("lossless", lossless)
        }.toString().encodeToByteArray()
        runReport {
            host.httpOrNull(
                HttpRequest(
                    url = url,
                    method = "POST",
                    headers = streamHeaders,
                    body = payload,
                    contentType = "text/plain",
                )
            )
        }
    }

    private fun openStreamer(server: Server, id: String, report: (DiagnosticStep) -> Unit): OpenOutcome {
        val base = "${server.url}/track/${enc(id)}"
        val gated = needsSession(server)
        var held = if (gated) sessionFor(report) ?: return OpenOutcome.NoSession else null
        repeat(2) { attempt ->
            val url = withSession(base, held)
            val response = host.httpOrNull(HttpRequest(url, headers = streamHeaders + HeadRange))
            if (response?.ok == true) return OpenOutcome.Opened(url, response.body)
            if (response?.code == 429) return OpenOutcome.RateLimited(recordRateLimit(server.url, response))
            if (!gated || response?.code != 401 || attempt == 1) return OpenOutcome.Failed
            forgetSession()
            held = sessionFor(report) ?: return OpenOutcome.NoSession
        }
        return OpenOutcome.Failed
    }

    private fun openHiFi(server: Server, id: String): OpenOutcome {
        var sawNonFlac = false
        for (quality in HiFiQualities) {
            val response = host.httpRetryOrNull(
                HttpRequest("${server.url}/track/?id=${enc(id)}&quality=$quality", headers = headers),
            )?.takeIf { it.ok } ?: continue
            val streamUrl = extractHiFiStreamUrl(response.text) ?: continue
            val head = host.httpRetryOrNull(HttpRequest(streamUrl, headers = streamHeaders + HeadRange))
                ?.takeIf { it.ok } ?: continue
            if (flacInfo(head.body) != null) return OpenOutcome.Opened(streamUrl, head.body)
            sawNonFlac = true
        }
        return if (sawNonFlac) OpenOutcome.NotFlac else OpenOutcome.Failed
    }

    internal fun extractHiFiStreamUrl(text: String): String? {
        val root = runCatching { json.parseToJsonElement(text) as? JsonObject }.getOrNull() ?: return null
        val payload = (root as? JsonObject)?.get("data") ?: root
        val objects = when (payload) {
            is JsonObject -> listOf(payload)
            is JsonArray -> payload.mapNotNull { it as? JsonObject }
            else -> emptyList()
        }
        for (obj in objects) {
            val manifest = obj["manifest"]
            if (manifest is JsonPrimitive && manifest.isString) {
                fromHiFiManifestText(manifest.content)?.let { return it }
            } else if (manifest is JsonObject) {
                urlFromHiFiManifestJson(manifest)?.let { return it }
            }
            obj.string("OriginalTrackUrl")?.takeIf { it.startsWith("http") }?.let { return it }
        }
        return null
    }

    private fun fromHiFiManifestText(raw: String): String? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        val decoded = runCatching { Base64.getDecoder().decode(trimmed).decodeToString() }
            .recoverCatching { Base64.getUrlDecoder().decode(trimmed).decodeToString() }
            .getOrElse { trimmed }
        if ("<MPD" in decoded) return null
        val parsed = runCatching { json.parseToJsonElement(decoded) as? JsonObject }.getOrNull()
        if (parsed != null) return urlFromHiFiManifestJson(parsed)
        return HttpUrlRegex.find(decoded)?.value
    }

    private fun urlFromHiFiManifestJson(manifest: JsonObject): String? {
        val urls = (manifest["urls"] as? JsonArray)
            ?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.takeIf { u -> u.startsWith("http") } }
            .orEmpty()
        if (urls.isEmpty()) return null
        return urls.minByOrNull { url ->
            val low = url.lowercase()
            when {
                "flac" in low -> 0
                "lossless" in low -> 1
                "hi-res" in low || "hires" in low -> 2
                "high" in low -> 3
                else -> 4
            }
        } ?: urls.first()
    }

    private fun searchRequest(server: Server, query: String, limit: Int, sessionValue: String? = null): HttpRequest = when (server.kind) {
        Kind.Conductor -> HttpRequest(withSession("${server.url}/catalog/search/tracks?q=${enc(query)}&limit=$limit", sessionValue), headers = headers)
        Kind.Streamer -> HttpRequest(withSession("${server.url}/search/tracks?q=${enc(query)}&limit=$limit", sessionValue), headers = headers)
        Kind.HiFi -> HttpRequest("${server.url}/search/?s=${enc(query)}", headers = headers)
        Kind.Relay -> HttpRequest("${server.url}/search?q=${enc(query)}&n=$limit", headers = relayHeaders)
    }

    private fun tracksIn(kind: Kind, text: String): List<CatalogTrack> = when (kind) {
        Kind.Conductor, Kind.Streamer -> tracksIn(text)
        Kind.HiFi -> hifiTracksIn(text)
        Kind.Relay -> relayTracksIn(text)
    }

    internal fun tracksIn(text: String): List<CatalogTrack> {
        val root = runCatching { json.parseToJsonElement(text) as? JsonObject }.getOrNull() ?: return emptyList()
        val tracks = root["tracks"] as? JsonArray ?: return emptyList()
        return tracks.mapNotNull { element ->
            val t = element as? JsonObject ?: return@mapNotNull null
            if ((t["playable"] as? JsonPrimitive)?.booleanOrNull == false) return@mapNotNull null
            val id = t.string("trackId") ?: t.string("id") ?: return@mapNotNull null
            val artists = (t["artistNames"] as? JsonArray)
                ?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.takeIf(String::isNotBlank) }
                ?.takeIf { it.isNotEmpty() }
                ?: (t["artists"] as? JsonArray)
                    ?.mapNotNull { el ->
                        (el as? JsonObject)?.let { it.string("displayName") ?: it.string("name") }?.takeIf(String::isNotBlank)
                    }
                    .orEmpty()
            val duration = (t["duration"] as? JsonPrimitive)?.longOrNull?.let { if (it > 10_000) it else it * 1000 }
            CatalogTrack(
                id = id,
                title = t.string("title") ?: return@mapNotNull null,
                artist = artists.joinToString(", "),
                album = t.string("albumTitle") ?: t.string("releaseTitle"),
                durationMs = duration,
                isrc = t.string("isrc"),
            )
        }
    }

    internal fun hifiTracksIn(text: String): List<CatalogTrack> {
        val root = runCatching { json.parseToJsonElement(text) as? JsonObject }.getOrNull() ?: return emptyList()
        val items = hifiItems(root) ?: return emptyList()
        return items.mapNotNull { element ->
            val t = element as? JsonObject ?: return@mapNotNull null
            if ((t["allowStreaming"] as? JsonPrimitive)?.booleanOrNull == false) return@mapNotNull null
            if ((t["streamReady"] as? JsonPrimitive)?.booleanOrNull == false) return@mapNotNull null
            if ((t["playable"] as? JsonPrimitive)?.booleanOrNull == false) return@mapNotNull null
            val id = t.string("id") ?: t.string("trackId") ?: return@mapNotNull null
            val title = t.string("title") ?: return@mapNotNull null
            val artists = (t["artists"] as? JsonArray)
                ?.mapNotNull { (it as? JsonObject)?.string("name") }
                ?.filter { it.isNotBlank() }
                .orEmpty()
                .ifEmpty {
                    listOfNotNull(
                        (t["artist"] as? JsonObject)?.string("name") ?: t.string("artistName"),
                    ).filter { it.isNotBlank() }
                }
            val album = (t["album"] as? JsonObject)?.string("title") ?: t.string("albumTitle")
            val duration = (t["duration"] as? JsonPrimitive)?.longOrNull?.let { if (it > 10_000) it else it * 1000 }
            CatalogTrack(
                id = id,
                title = title,
                artist = artists.joinToString(", "),
                album = album?.takeIf { it.isNotBlank() },
                durationMs = duration,
                isrc = t.string("isrc"),
            )
        }
    }

    private fun hifiItems(root: JsonObject): JsonArray? {
        val data = root["data"] as? JsonObject
        return (data?.get("items") as? JsonArray)
            ?: ((data?.get("tracks") as? JsonObject)?.get("items") as? JsonArray)
            ?: ((root["tracks"] as? JsonObject)?.get("items") as? JsonArray)
            ?: (root["items"] as? JsonArray)
    }

    internal fun relayTracksIn(text: String): List<CatalogTrack> {
        val root = runCatching { json.parseToJsonElement(text) as? JsonObject }.getOrNull() ?: return emptyList()
        val rows = root["data"] as? JsonArray ?: return emptyList()
        return rows.mapNotNull { element ->
            val t = element as? JsonObject ?: return@mapNotNull null
            CatalogTrack(
                id = t.string("id") ?: return@mapNotNull null,
                title = t.string("title") ?: return@mapNotNull null,
                artist = t.string("artist").orEmpty().split(RelayArtistJoin).joinToString(", ") { it.trim() },
                album = t.string("album")?.takeIf { it.isNotBlank() },
                durationMs = (t["duration"] as? JsonPrimitive)?.longOrNull?.let { if (it > 10_000) it else it * 1000 },
                isrc = t.string("isrc"),
            )
        }
    }

    // ---- rate limits ----------------------------------------------------------------------------

    private fun recordRateLimit(serverUrl: String, response: HttpResponse): Long {
        val waitS = retryAfterSeconds(response)
        val until = System.currentTimeMillis() + waitS * 1000L
        rateLimitedUntil.merge(serverUrl, until, ::maxOf)
        return waitS
    }

    private fun retryAfterSeconds(response: HttpResponse): Long {
        val header = response.header("Retry-After")?.trim()?.toLongOrNull()
        val body = if (header == null) {
            runCatching { json.parseToJsonElement(response.text) as? JsonObject }
                .getOrNull()
                ?.let { (it["retryAfter"] as? JsonPrimitive)?.longOrNull }
        } else null
        return (header ?: body ?: DefaultRetryAfterS).coerceIn(1L, MaxRetryAfterS)
    }

    private fun rateLimitRemainingS(serverUrl: String): Long {
        val until = rateLimitedUntil[serverUrl] ?: return 0L
        val leftMs = until - System.currentTimeMillis()
        if (leftMs <= 0L) {
            rateLimitedUntil.remove(serverUrl, until)
            return 0L
        }
        return (leftMs + 999L) / 1000L
    }

    // ---- monochrome session check ---------------------------------------------------------------

    private fun sessionFor(report: (DiagnosticStep) -> Unit): String? {
        val testing = report !== Quiet
        val held = liveSession()
        if (held != null && held.expiresAt - RenewAheadS > nowSeconds()) return held.value
        val running = startCheck(force = testing)
        if (held != null) return held.value
        if (running == null) return null
        report(DiagnosticStep("Xác minh nhanh", null, "Đang mở thẻ xác minh Monochrome…"))
        val wait = if (testing) TestCheckWaitMs else (host.waitMs - CheckMarginMs).coerceAtLeast(CheckWaitMs)
        val fresh = runCatching { running.get(wait, TimeUnit.MILLISECONDS) }.getOrNull()
        report(
            DiagnosticStep(
                "Xác minh nhanh",
                fresh != null,
                if (fresh != null) "Đã xác minh phiên" else "Chưa hoàn tất xác minh — hãy chạm thẻ xác minh phía trên khi ứng dụng đang mở",
            ),
        )
        return fresh?.value
    }

    private fun startCheck(force: Boolean): CompletableFuture<Session?>? = synchronized(checkLock) {
        checking?.let { return it }
        val rest = CheckRestMs[failedChecks.coerceAtMost(CheckRestMs.lastIndex)]
        if (!force && System.currentTimeMillis() - lastFailedAt < rest) return null
        val future = CompletableFuture<Session?>()
        checking = future
        thread(name = "MonochromeCheck", isDaemon = true) {
            val fresh = runCatching { newSession() }.getOrNull()
            synchronized(checkLock) {
                checking = null
                if (fresh != null) {
                    failedChecks = 0
                } else {
                    failedChecks++
                    lastFailedAt = System.currentTimeMillis()
                }
            }
            future.complete(fresh)
        }
        future
    }

    private fun newSession(): Session? {
        val token = host.webCheck(WebCheck(CheckUrl, TurnstileField, "Monochrome")) ?: return null
        val body = buildJsonObject { put("token", token) }.toString().encodeToByteArray()
        val response = host.httpOrNull(HttpRequest(SessionUrl, method = "POST", headers = headers, body = body, contentType = "application/json"))
        if (response?.code == 429) {
            recordRateLimit(DefaultServer.url, response)
            host.log("Monochrome yêu cầu giảm tần suất xác minh phiên")
            return null
        }
        if (response?.ok != true) {
            host.log("Monochrome từ chối mã xác minh (${response?.code ?: "ngoại tuyến"})")
            return null
        }
        val root = runCatching { json.parseToJsonElement(response.text) as? JsonObject }.getOrNull() ?: return null
        val value = root.string("session").orEmpty()
        val now = nowSeconds()
        val expiresAt = (root["expires"] as? JsonPrimitive)?.longOrNull?.takeIf { value.isNotEmpty() && it > now } ?: (now + NoSessionS)
        val fresh = Session(value, expiresAt)
        session = fresh
        host.storage.set(SessionKey, value)
        host.storage.set(SessionExpiresKey, expiresAt.toString())
        return fresh
    }

    private fun liveSession(): Session? = session?.takeIf { it.expiresAt > nowSeconds() }

    private fun readSession(): Session? {
        val value = host.storage.get(SessionKey) ?: return null
        val expiresAt = host.storage.get(SessionExpiresKey)?.toLongOrNull() ?: return null
        return Session(value, expiresAt)
    }

    private fun forgetSession() {
        session = null
        host.storage.set(SessionKey, null)
        host.storage.set(SessionExpiresKey, null)
    }

    private fun needsSession(server: Server): Boolean = hostOf(server.url) in SessionHosts

    private fun withSession(url: String, value: String?): String =
        if (value.isNullOrEmpty()) url else "$url${if ('?' in url) '&' else '?'}s=${enc(value)}"

    private fun resolveUrl(base: String, target: String): String? =
        runCatching { URI("$base/").resolve(target).toString() }.getOrNull()

    private fun nowSeconds(): Long = System.currentTimeMillis() / 1000

    // ---- servers people add ---------------------------------------------------------------------

    override suspend fun addServer(link: String): ServerProblem? {
        val (base, origin) = linkParts(link) ?: return ServerProblem.NotALink
        val direct = listOf(base, origin).distinct().firstNotNullOfOrNull { identify(it) }
        val found = direct ?: run {
            val page = host.httpOrNull(HttpRequest(origin, headers = pageHeaders)) ?: return ServerProblem.Unreachable
            if (!page.ok) return ServerProblem.NotAServer
            serverInSite(origin, page.text)?.copy(name = hostOf(origin))
        } ?: return ServerProblem.NotAServer
        if (all.any { it.url == found.url }) return ServerProblem.AlreadyAdded
        added = added + found
        saveServers()
        clearDown(found.url)
        return null
    }

    override fun removeServer(url: String) {
        added = added.filterNot { it.url == url }
        saveServers()
        clearDown(url)
        rateLimitedUntil.remove(url)
        matches.keys.removeIf { it.startsWith("$url|") }
        misses.keys.removeIf { it.startsWith("$url|") }
    }

    private fun identify(base: String): Server? = Kind.entries.firstNotNullOfOrNull { kind ->
        val server = Server(base, kind, hostOf(base))
        host.httpOrNull(searchRequest(server, "test", 1))?.takeIf { it.ok && answersSearch(kind, it.text) }?.let { server }
    }

    private fun answersSearch(kind: Kind, text: String): Boolean {
        val root = runCatching { json.parseToJsonElement(text) as? JsonObject }.getOrNull() ?: return false
        return when (kind) {
            Kind.Conductor, Kind.Streamer -> root["tracks"] is JsonArray
            Kind.HiFi -> hifiItems(root) != null
            Kind.Relay -> root["data"] is JsonArray
        }
    }

    private fun serverInSite(origin: String, html: String): Server? {
        val pageLinks = ServerLink.findAll(html).map { it.value }
        val scriptRefs = ScriptSrc.findAll(html).map { it.groupValues[1] } +
            ModulePreloadHref.findAll(html).map { it.groupValues[1].ifEmpty { it.groupValues[2] } }
        val scriptLinks = scriptRefs
            .mapNotNull { runCatching { URI("$origin/").resolve(it).toString() }.getOrNull() }
            .filter { it.startsWith("$origin/") }
            .distinct()
            .take(MaxScripts)
            .mapNotNull { script -> host.httpOrNull(HttpRequest(script, headers = pageHeaders))?.takeIf { it.ok }?.text }
            .flatMap { script -> ServerLink.findAll(script).map { it.value } }
        return (pageLinks + scriptLinks)
            .filter { link ->
                hostOf(link).let {
                    it.startsWith("conductor.") || it.startsWith("tracks.") || "relay" in it || "hifi" in it || "monochrome" in it || "squid" in it || "lossless" in it
                }
            }
            .distinct()
            .take(MaxCandidates)
            .firstNotNullOfOrNull { identify(it) }
    }

    private fun linkParts(link: String): Pair<String, String>? {
        val text = link.trim().replace(" ", "%20").let { if ("://" in it) it else "https://$it" }
        val uri = runCatching { URI(text) }.getOrNull() ?: return null
        if (uri.scheme !in setOf("https", "http") || uri.host.isNullOrBlank()) return null
        val origin = "${uri.scheme}://${uri.rawAuthority}"
        return (origin + uri.rawPath.orEmpty()).trimEnd('/') to origin
    }

    private fun readServers(): List<Server> = runCatching {
        val saved = json.parseToJsonElement(host.storage.get(ServersKey) ?: return emptyList()) as JsonArray
        saved.mapNotNull { element ->
            val o = element as? JsonObject ?: return@mapNotNull null
            val kind = Kind.entries.firstOrNull { it.name == o.string("kind") } ?: return@mapNotNull null
            Server(o.string("url") ?: return@mapNotNull null, kind, o.string("name").orEmpty())
        }
    }.getOrDefault(emptyList())

    private fun saveServers() {
        val list = buildJsonArray {
            added.forEach { server ->
                addJsonObject {
                    put("url", server.url)
                    put("kind", server.kind.name)
                    put("name", server.name)
                }
            }
        }
        host.storage.set(ServersKey, list.toString())
    }

    // ---- servers that didn't answer -------------------------------------------------------------

    private fun reachable(server: Server): Boolean {
        val response = host.httpRetryOrNull(searchRequest(server, "test", 1, liveSession()?.value?.takeIf { needsSession(server) }), attempts = 2)
        if (response?.ok == true) {
            clearDown(server.url)
            return true
        }
        markDown(server.url, "${server.name} không phản hồi (${response?.code ?: "ngoại tuyến"})")
        return false
    }

    private fun markDown(url: String, reason: String) {
        host.storage.set("$DownKey$url", reason)
        host.storage.set("$DownAtKey$url", System.currentTimeMillis().toString())
    }

    private fun clearDown(url: String) = host.storage.set("$DownKey$url", null)

    private fun downReason(server: Server): String? {
        val reason = host.storage.get("$DownKey${server.url}") ?: return null
        val markedAt = host.storage.get("$DownAtKey${server.url}")?.toLongOrNull() ?: 0L
        return reason.takeIf { System.currentTimeMillis() - markedAt < UnreachableRetryMs }
    }

    internal class FlacInfo(val bitsPerSample: Int, val sampleRate: Int) {
        val hiRes: Boolean get() = bitsPerSample > 16 || sampleRate > 48_000
        private val rate: String get() = if (sampleRate % 1000 == 0) "${sampleRate / 1000}" else String.format("%.1f", sampleRate / 1000.0)
        val shortLabel: String get() = if (hiRes) "Hi-Res FLAC" else "FLAC"
        val label: String get() = "$shortLabel · $bitsPerSample-bit / $rate kHz"
    }

    internal fun flacInfo(bytes: ByteArray): FlacInfo? {
        if (bytes.size < 4 || bytes.copyOfRange(0, 4).decodeToString() != "fLaC") return null
        if (bytes.size < 4 + 4 + 18) return FlacInfo(16, 44_100)
        val b = bytes.copyOfRange(8, 26).map { it.toInt() and 0xff }
        val sampleRate = (b[10] shl 12) or (b[11] shl 4) or (b[12] shr 4)
        val bits = (((b[12] and 0x01) shl 4) or (b[13] shr 4)) + 1
        return if (sampleRate in 8_000..768_000 && bits in 8..32) FlacInfo(bits, sampleRate) else FlacInfo(16, 44_100)
    }

    private fun JsonObject.string(name: String): String? = (this[name] as? JsonPrimitive)?.contentOrNull

    private fun ModuleHost.httpOrNull(request: HttpRequest): HttpResponse? =
        try {
            http(request)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Throwable) {
            null
        }

    private fun ModuleHost.httpWithRetry(request: HttpRequest, attempts: Int = 3): HttpResponse {
        var lastResponse: HttpResponse? = null
        var lastError: Throwable? = null
        for (attempt in 1..attempts) {
            try {
                val response = http(request)
                lastResponse = response
                if (response.code !in RetryableCodes || attempt == attempts) return response
            } catch (e: CancellationException) {
                throw e
            } catch (t: Throwable) {
                lastError = t
                if (t is SocketTimeoutException ||
                    t is InterruptedIOException ||
                    t is UnknownHostException ||
                    t is ConnectException ||
                    attempt == attempts
                ) {
                    throw t
                }
            }
            try {
                Thread.sleep(80L * attempt)
            } catch (_: InterruptedException) {
                Thread.currentThread().interrupt()
                break
            }
        }
        lastResponse?.let { return it }
        throw lastError ?: IllegalStateException("Request failed")
    }

    private fun ModuleHost.httpRetryOrNull(request: HttpRequest, attempts: Int = 3): HttpResponse? =
        try {
            httpWithRetry(request, attempts)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Throwable) {
            null
        }

    private fun enc(text: String) = URLEncoder.encode(text, "UTF-8").replace("+", "%20")

    private fun hostOf(url: String): String = runCatching { URI(url).host }.getOrNull().orEmpty()

    private fun originOf(url: String): String = URI(url).let { "${it.scheme}://${it.rawAuthority}" }

    companion object {
        const val Id = "monochrome"
        private val Quiet: (DiagnosticStep) -> Unit = {}
        private const val CheckUrl = "https://monochrome.st/challenge"
        private const val TurnstileField = "cf-turnstile-response"
        private const val SessionUrl = "https://conductor.monochrome.st/session"
        private const val SessionKey = "session"
        private const val SessionExpiresKey = "session_expires"
        private val SessionHosts = setOf(
            "conductor.monochrome.st",
            "apiv2.monochrome.st",
            "apiv2n2.monochrome.st",
            "search-api.monochrome.st",
            "tracks.monochrome.st",
            "senl.monochrome.st",
        )
        private const val RenewAheadS = 30L * 60
        private const val NoSessionS = 40L * 60
        private const val CheckWaitMs = 8_000L
        private const val CheckMarginMs = 4_000L
        private const val TestCheckWaitMs = 60_000L
        private val CheckRestMs = longArrayOf(0L, 60_000L, 5 * 60_000L, 15 * 60_000L)
        private val DefaultServer = Server("https://conductor.monochrome.st", Kind.Conductor, "conductor.monochrome.st")
        private val HiFiQualities = listOf("HI_RES_LOSSLESS", "LOSSLESS")
        private val RetryableCodes = setOf(502, 503, 504)
        private const val ServersKey = "servers"
        private const val DownKey = "unreachable@"
        private const val DownAtKey = "unreachable_at@"
        private const val SearchLimit = 8
        private const val MaxMatchedCandidates = 3
        private const val MaxPlayAttempts = 3
        private const val DefaultRetryAfterS = 5L
        private const val MaxRetryAfterS = 300L
        private const val MissMemoryMs = 30L * 60 * 1000
        private const val UnreachableRetryMs = 10L * 60 * 1000
        private const val MaxScripts = 8
        private const val MaxCandidates = 8
        private val HeadRange = "Range" to "bytes=0-41"
        private val RelayArtistJoin = Regex("""(?<! )&(?! )""")
        private val ScriptSrc = Regex("""<script[^>]+src=["']([^"']+)["']""", RegexOption.IGNORE_CASE)
        private val ModulePreloadHref = Regex(
            """<link[^>]+rel=["']modulepreload["'][^>]+href=["']([^"']+)["']|<link[^>]+href=["']([^"']+)["'][^>]+rel=["']modulepreload["']""",
            RegexOption.IGNORE_CASE,
        )
        private val ServerLink = Regex("""https://[a-z0-9-]+(?:\.[a-z0-9-]+)+""")
        private val HttpUrlRegex = Regex("""https?://[^\s"'<>]+""")
    }
}
