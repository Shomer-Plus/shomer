package org.shomer.android

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import javax.net.ssl.SSLSocket

/**
 * Rimon-Style Embedded Local HTTP/HTTPS Filtering Proxy on `127.0.0.1:8899` (ADR-0026).
 *
 * Wired into normal Chrome automatically via Android 10+ `VpnService.Builder.setHttpProxy`:
 * 1. Blocks disallowed domains at `CONNECT` before opening any upstream socket (0 bytes, 0 flash).
 * 2. When the user installed `Shomer+ Local CA`, intercepts ONLY search engines (`google.*`, `bing.com`)
 *    to strip `data:image;base64`, Sponsored cards (`ממומן`), and blocked Google tabs BEFORE Chrome paints 1 pixel.
 * 3. Passes ALL other domains (banking, WhatsApp, normal sites, and everything before CA install) as raw
 *    zero-MITM TCP passthrough so zero apps ever break.
 */
class LocalFilteringProxy(
    private val caManager: LocalCaManager,
    private val configProvider: () -> HtmlDomSanitizer.Config,
    private val isCaTrustedProvider: () -> Boolean,
    private val isHebrewProvider: () -> Boolean,
    private val onBlockedEvent: () -> Unit,
    private val nsfwVisionEngine: NsfwVisionEngine? = null,
    private val nsfwTierProvider: () -> NsfwVisionGuard.ProtectionTier = { NsfwVisionGuard.ProtectionTier.OFF },
    private val proxyPort: Int = PROXY_PORT,
) {
    companion object {
        const val PROXY_HOST = "127.0.0.1"
        const val PROXY_PORT = 8899
        private const val SOCKET_TIMEOUT_MS = 12_000
    }

    private val running = AtomicBoolean(false)
    private val autoBypassHosts = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()
    private val ownedNsfwEngine: NsfwVisionEngine? = if (nsfwVisionEngine == null) {
        NsfwVisionEngine(classifier = PixelHeuristicNsfwClassifier)
    } else {
        null
    }
    private val effectiveNsfwEngine: NsfwVisionEngine = nsfwVisionEngine ?: ownedNsfwEngine!!
    private var serverSocket: ServerSocket? = null
    private var acceptThread: Thread? = null
    private var workerPool: ExecutorService? = null

    val isRunning: Boolean
        get() = running.get()

    val boundPort: Int
        get() = serverSocket?.localPort ?: -1

    fun start(): Boolean {
        if (running.get()) return true
        return try {
            val ss = ServerSocket(proxyPort, 64, InetAddress.getByName(PROXY_HOST))
            serverSocket = ss
            workerPool = Executors.newCachedThreadPool()
            running.set(true)
            val thread = Thread({ acceptLoop(ss) }, "ShomerLocalProxyAccept")
            thread.isDaemon = true
            acceptThread = thread
            thread.start()
            true
        } catch (_: Exception) {
            stop()
            false
        }
    }

    fun stop() {
        running.set(false)
        try { serverSocket?.close() } catch (_: Exception) {}
        serverSocket = null
        try { workerPool?.shutdownNow() } catch (_: Exception) {}
        workerPool = null
        try { acceptThread?.interrupt() } catch (_: Exception) {}
        acceptThread = null
        try { ownedNsfwEngine?.close() } catch (_: Exception) {}
    }

    private fun acceptLoop(ss: ServerSocket) {
        while (running.get() && !ss.isClosed) {
            try {
                val client = ss.accept()
                workerPool?.execute { handleClient(client) }
            } catch (_: Exception) {
                if (!running.get()) break
            }
        }
    }

    private fun handleClient(client: Socket) {
        try {
            client.soTimeout = SOCKET_TIMEOUT_MS
            val input = BufferedInputStream(client.getInputStream())
            val output = client.getOutputStream()

            val requestLine = readLineCrLf(input) ?: return
            val parts = requestLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase(Locale.US)
            val target = parts[1]

            // Drain proxy headers
            val headers = LinkedHashMap<String, String>()
            while (true) {
                val line = readLineCrLf(input) ?: break
                if (line.isEmpty()) break
                val colon = line.indexOf(':')
                if (colon > 0) {
                    headers[line.substring(0, colon).trim()] = line.substring(colon + 1).trim()
                }
            }

            if (method == "CONNECT") {
                handleConnect(client, input, output, target)
            } else {
                handlePlainHttp(output, method, target, headers)
            }
        } catch (_: Exception) {
        } finally {
            try { client.close() } catch (_: Exception) {}
        }
    }

    private fun handleConnect(
        client: Socket,
        clientIn: InputStream,
        clientOut: OutputStream,
        authority: String,
    ) {
        val host = authority.substringBefore(':').lowercase(Locale.US).trimEnd('.')
        val port = authority.substringAfter(':', "443").toIntOrNull() ?: 443
        val cfg = configProvider()

        // 1. Pre-Connect Domain Blocking (0 bytes fetched, 0 flash!)
        if (DnsPacketProcessor.shouldBlockDomain(
                rawDomain = host,
                normalizedBlocked = cfg.blockedDomains,
                normalizedAllowed = cfg.allowedDomains,
                criticalServerHost = cfg.criticalServerHost,
                allowlistOnly = cfg.allowlistOnly,
            )
        ) {
            onBlockedEvent()
            clientOut.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n".toByteArray())
            clientOut.flush()
            return
        }

        // 2. Universal Rimon-style Local TLS Filtering across ALL general web hosts in Chrome
        //    (banking, auth, gov.il, WhatsApp & auto-learned pinned apps bypass cleanly!)
        if (port == 443 &&
            isCaTrustedProvider() &&
            LocalCaManager.shouldInspectTlsHost(host) &&
            host !in autoBypassHosts
        ) {
            handleLocalWebMitm(client, clientOut, host, cfg)
            return
        }

        // 3. Zero-MITM Raw TCP Tunnel Passthrough (banking, apps, all other hosts)
        var upstream: Socket? = null
        try {
            upstream = Socket(host, port)
            upstream.soTimeout = SOCKET_TIMEOUT_MS
            clientOut.write("HTTP/1.1 200 Connection Established\r\n\r\n".toByteArray())
            clientOut.flush()

            val upIn = upstream.getInputStream()
            val upOut = upstream.getOutputStream()
            val t1 = Thread { pipe(clientIn, upOut) }
            t1.isDaemon = true
            t1.start()
            pipe(upIn, clientOut)
            t1.join(1500)
        } catch (_: Exception) {
            try {
                clientOut.write("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n".toByteArray())
                clientOut.flush()
            } catch (_: Exception) {}
        } finally {
            try { upstream?.close() } catch (_: Exception) {}
        }
    }

    private fun handleLocalWebMitm(
        client: Socket,
        rawOut: OutputStream,
        host: String,
        cfg: HtmlDomSanitizer.Config,
    ) {
        rawOut.write("HTTP/1.1 200 Connection Established\r\n\r\n".toByteArray())
        rawOut.flush()

        val sslCtx = caManager.getSslContextForHost(host)
        val sslSocket = (sslCtx.socketFactory.createSocket(client, host, 443, true) as SSLSocket).apply {
            useClientMode = false
            soTimeout = SOCKET_TIMEOUT_MS
        }
        try {
            try {
                sslSocket.startHandshake()
            } catch (_: Exception) {
                // Self-healing: if a certificate-pinned Android app rejects our User CA,
                // automatically bypass this host on subsequent retries — EXCEPT critical
                // search/video hosts (google.com, youtube.com, bing.com) so a pinned background
                // app can NEVER poison Chrome's content filtering (ADR-0029)!
                if (!isProtectedFilterHost(host)) {
                    autoBypassHosts.add(host)
                }
                return
            }
            val tlsIn = BufferedInputStream(sslSocket.inputStream)
            val tlsOut = sslSocket.outputStream

            val reqLine = readLineCrLf(tlsIn) ?: return
            val parts = reqLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase(Locale.US)
            val path = parts[1]
            val fullUrl = "https://$host$path"

            val reqHeaders = LinkedHashMap<String, String>()
            while (true) {
                val line = readLineCrLf(tlsIn) ?: break
                if (line.isEmpty()) break
                val colon = line.indexOf(':')
                if (colon > 0) {
                    reqHeaders[line.substring(0, colon).trim()] = line.substring(colon + 1).trim()
                }
            }

            val contentLen = reqHeaders.entries
                .firstOrNull { it.key.equals("content-length", true) }
                ?.value?.toIntOrNull() ?: 0
            val reqBody = if (contentLen in 1..(2 * 1024 * 1024)) {
                readExactBytes(tlsIn, contentLen)
            } else {
                null
            }

            // Pre-Fetch URL Check across ALL websites (ads, blocked tabs, image/video extensions)
            // Allowlisted sites (e.g. dirshu.co.il) permit full media (images/videos) while keeping ad-blocking active!
            val refererHdr = reqHeaders.entries.firstOrNull { it.key.equals("referer", true) }?.value
            val effectiveCfg = HtmlDomSanitizer.effectiveConfigForRequest(fullUrl, refererHdr, cfg)
            val acceptHdr = reqHeaders.entries.firstOrNull { it.key.equals("accept", true) }?.value ?: ""
            val isMain = acceptHdr.contains("text/html", ignoreCase = true)
            val blockReason = HtmlDomSanitizer.getBlockReasonForUrl(fullUrl, effectiveCfg, isMainFrame = isMain)
            if (blockReason != null) {
                onBlockedEvent()
                if (isMain) {
                    val html = HtmlDomSanitizer.renderBlockedPageHtml(blockReason, isHebrewProvider())
                    writeHttpResponse(tlsOut, 403, "Forbidden", "text/html; charset=utf-8", html.toByteArray(StandardCharsets.UTF_8))
                } else {
                    writeHttpResponse(tlsOut, 204, "No Content", "text/plain", ByteArray(0))
                }
                return
            }

            forwardAndSanitizeHttp(tlsOut, method, fullUrl, reqHeaders, effectiveCfg, reqBody)
        } catch (_: Exception) {
        } finally {
            try { sslSocket.close() } catch (_: Exception) {}
        }
    }

    private fun handlePlainHttp(
        clientOut: OutputStream,
        method: String,
        targetUrl: String,
        headers: Map<String, String>,
    ) {
        val cfg = configProvider()
        val refererHdr = headers.entries.firstOrNull { it.key.equals("referer", true) }?.value
        val effectiveCfg = HtmlDomSanitizer.effectiveConfigForRequest(targetUrl, refererHdr, cfg)
        val blockReason = HtmlDomSanitizer.getBlockReasonForUrl(targetUrl, effectiveCfg, isMainFrame = true)
        if (blockReason != null) {
            onBlockedEvent()
            val html = HtmlDomSanitizer.renderBlockedPageHtml(blockReason, isHebrewProvider())
            writeHttpResponse(clientOut, 403, "Forbidden", "text/html; charset=utf-8", html.toByteArray(StandardCharsets.UTF_8))
            return
        }
        forwardAndSanitizeHttp(clientOut, method, targetUrl, headers, effectiveCfg)
    }

    private fun forwardAndSanitizeHttp(
        out: OutputStream,
        method: String,
        fullUrl: String,
        reqHeaders: Map<String, String>,
        cfg: HtmlDomSanitizer.Config,
        reqBody: ByteArray? = null,
    ) {
        var conn: HttpURLConnection? = null
        try {
            // CRITICAL: Always use Proxy.NO_PROXY so the local proxy never loops back into itself
            // when VpnService.Builder.setHttpProxy(127.0.0.1:8899) is active!
            conn = (URL(fullUrl).openConnection(java.net.Proxy.NO_PROXY) as HttpURLConnection).apply {
                requestMethod = method
                instanceFollowRedirects = false
                connectTimeout = 8_000
                readTimeout = 10_000
                for ((k, v) in reqHeaders) {
                    val lk = k.lowercase(Locale.US)
                    if (lk == "accept-encoding" || lk == "proxy-connection" || lk == "connection") continue
                    setRequestProperty(k, v)
                }
                setRequestProperty("Accept-Encoding", "identity")
                if (reqBody != null && reqBody.isNotEmpty() && (method == "POST" || method == "PUT" || method == "PATCH")) {
                    doOutput = true
                    outputStream.use { it.write(reqBody) }
                }
            }

            val status = conn.responseCode
            val statusMsg = conn.responseMessage ?: "OK"
            val contentType = conn.contentType ?: "application/octet-stream"
            val lowerCt = contentType.lowercase(Locale.US)
            val location = conn.getHeaderField("Location")
            val preservedHeaders = collectPreservedHeaders(conn)

            if (status in 300..399 && !location.isNullOrBlank()) {
                val extra = buildString {
                    append("Location: ").append(location).append("\r\n")
                    for ((hk, hv) in preservedHeaders) {
                        append(hk).append(": ").append(hv).append("\r\n")
                    }
                }
                val resp = "HTTP/1.1 $status $statusMsg\r\n${extra}Content-Length: 0\r\nConnection: close\r\n\r\n"
                out.write(resp.toByteArray(StandardCharsets.UTF_8))
                out.flush()
                return
            }

            // Universal Pre-Render Binary Media Blocking across ANY website (0 pixels reach Chrome!)
            if (cfg.blockImages && lowerCt.startsWith("image/")) {
                onBlockedEvent()
                writeHttpResponse(out, 204, "No Content", "text/plain", ByteArray(0))
                return
            }
            if (cfg.blockVideos && (lowerCt.startsWith("video/") || lowerCt.contains("mpegurl") || lowerCt.contains("dash+xml"))) {
                onBlockedEvent()
                writeHttpResponse(out, 204, "No Content", "text/plain", ByteArray(0))
                return
            }

            val bodyStream = if (status in 200..399) conn.inputStream else conn.errorStream
            val rawBytes = bodyStream?.use { readBoundedBytes(it, 6 * 1024 * 1024) } ?: ByteArray(0)

            // ADR-0032 Phase 3 (Issue #169): Active on-device NSFW Vision Guard for non-allowlisted
            // image/jpeg, image/png, image/webp responses (Path A TFLite MobileNetV2 or Path B
            // active PixelHeuristicNsfwClassifier, bounded concurrency, LRU SHA-256 cache,
            // and automatic SAFETY_MUST_ALLOW bypass for dirshu.co.il / gov.il).
            if (status in 200..299 &&
                rawBytes.isNotEmpty() &&
                NsfwVisionGuard.isInspectableImageContentType(contentType)
            ) {
                val host = HtmlDomSanitizer.extractHostFromUrl(fullUrl)
                val refererHdr = reqHeaders.entries.firstOrNull { it.key.equals("referer", true) }?.value
                val refHost = if (!refererHdr.isNullOrBlank()) HtmlDomSanitizer.extractHostFromUrl(refererHdr) else null
                val effectiveAllowlist = cfg.allowedDomains + BlocklistSyncManager.SAFETY_MUST_ALLOW
                val outcome = effectiveNsfwEngine.inspectImage(
                    host = host,
                    contentType = contentType,
                    imageBytes = rawBytes,
                    tier = nsfwTierProvider(),
                    allowlistedHosts = effectiveAllowlist,
                    refererHost = refHost,
                )
                if (outcome.blocked) {
                    onBlockedEvent()
                    val placeholder = NsfwVisionGuard.BLOCKED_IMAGE_PLACEHOLDER_SVG.toByteArray(StandardCharsets.UTF_8)
                    writeHttpResponse(out, 200, "OK", "image/svg+xml; charset=utf-8", placeholder)
                    return
                }
            }

            val finalBytes = if (lowerCt.contains("text/html") && rawBytes.isNotEmpty()) {
                val rawHtml = String(rawBytes, StandardCharsets.UTF_8)
                HtmlDomSanitizer.sanitizeHtml(rawHtml, cfg).toByteArray(StandardCharsets.UTF_8)
            } else {
                rawBytes
            }

            writeHttpResponse(out, status, statusMsg, contentType, finalBytes, preservedHeaders)
        } catch (_: Exception) {
            writeHttpResponse(out, 502, "Bad Gateway", "text/plain", ByteArray(0))
        } finally {
            try { conn?.disconnect() } catch (_: Exception) {}
        }
    }

    private fun isProtectedFilterHost(host: String): Boolean {
        val h = host.lowercase(Locale.US).trimEnd('.')
        return h == "google.com" || h.endsWith(".google.com") ||
            h == "google.co.il" || h.endsWith(".google.co.il") ||
            h == "youtube.com" || h.endsWith(".youtube.com") ||
            h == "bing.com" || h.endsWith(".bing.com") ||
            h == "duckduckgo.com" || h.endsWith(".duckduckgo.com")
    }

    private fun collectPreservedHeaders(conn: HttpURLConnection): List<Pair<String, String>> {
        val out = mutableListOf<Pair<String, String>>()
        for ((k, values) in conn.headerFields) {
            if (k == null) continue
            val lk = k.lowercase(Locale.US)
            if (lk == "set-cookie" || lk == "vary" || lk.startsWith("access-control-")) {
                for (v in values) {
                    if (!v.isNullOrBlank()) out.add(k to v)
                }
            }
        }
        return out
    }

    private fun readExactBytes(input: InputStream, length: Int): ByteArray {
        val buf = ByteArray(length)
        var offset = 0
        while (offset < length) {
            val n = input.read(buf, offset, length - offset)
            if (n <= 0) break
            offset += n
        }
        return if (offset == length) buf else buf.copyOf(offset)
    }

    private fun writeHttpResponse(
        out: OutputStream,
        status: Int,
        reason: String,
        contentType: String,
        body: ByteArray,
        extraHeaders: List<Pair<String, String>> = emptyList(),
    ) {
        val extra = buildString {
            for ((hk, hv) in extraHeaders) {
                append(hk).append(": ").append(hv).append("\r\n")
            }
        }
        val header = "HTTP/1.1 $status $reason\r\n" +
            "Content-Type: $contentType\r\n" +
            "Content-Length: ${body.size}\r\n" +
            extra +
            "Cache-Control: no-store\r\n" +
            "Connection: close\r\n\r\n"
        out.write(header.toByteArray(StandardCharsets.UTF_8))
        if (body.isNotEmpty()) out.write(body)
        out.flush()
    }

    private fun readLineCrLf(input: InputStream): String? {
        val baos = ByteArrayOutputStream()
        var prev = -1
        while (true) {
            val b = input.read()
            if (b == -1) return if (baos.size() == 0) null else baos.toString("UTF-8")
            if (b == '\n'.code) {
                val bytes = baos.toByteArray()
                val len = if (prev == '\r'.code && bytes.isNotEmpty()) bytes.size - 1 else bytes.size
                return String(bytes, 0, len, StandardCharsets.UTF_8)
            }
            baos.write(b)
            prev = b
        }
    }

    private fun readBoundedBytes(input: InputStream, maxBytes: Int): ByteArray {
        val baos = ByteArrayOutputStream()
        val buf = ByteArray(8192)
        var total = 0
        while (total < maxBytes) {
            val n = input.read(buf)
            if (n <= 0) break
            baos.write(buf, 0, n)
            total += n
        }
        return baos.toByteArray()
    }

    private fun pipe(src: InputStream, dst: OutputStream) {
        val buf = ByteArray(16384)
        try {
            while (true) {
                val n = src.read(buf)
                if (n <= 0) break
                dst.write(buf, 0, n)
                dst.flush()
            }
        } catch (_: Exception) {
        }
    }
}
