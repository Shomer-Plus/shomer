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
) {
    companion object {
        const val PROXY_HOST = "127.0.0.1"
        const val PROXY_PORT = 8899
        private const val SOCKET_TIMEOUT_MS = 12_000
    }

    private val running = AtomicBoolean(false)
    private val autoBypassHosts = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()
    private var serverSocket: ServerSocket? = null
    private var acceptThread: Thread? = null
    private var workerPool: ExecutorService? = null

    val isRunning: Boolean
        get() = running.get()

    fun start(): Boolean {
        if (running.get()) return true
        return try {
            val ss = ServerSocket(PROXY_PORT, 64, InetAddress.getByName(PROXY_HOST))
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
                // automatically bypass this host on subsequent retries so zero apps ever break!
                autoBypassHosts.add(host)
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

            // Pre-Fetch URL Check across ALL websites (ads, blocked tabs, image/video extensions)
            val acceptHdr = reqHeaders.entries.firstOrNull { it.key.equals("accept", true) }?.value ?: ""
            val isMain = acceptHdr.contains("text/html", ignoreCase = true)
            val blockReason = HtmlDomSanitizer.getBlockReasonForUrl(fullUrl, cfg, isMainFrame = isMain)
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

            forwardAndSanitizeHttp(tlsOut, method, fullUrl, reqHeaders, cfg)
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
        val blockReason = HtmlDomSanitizer.getBlockReasonForUrl(targetUrl, cfg, isMainFrame = true)
        if (blockReason != null) {
            onBlockedEvent()
            val html = HtmlDomSanitizer.renderBlockedPageHtml(blockReason, isHebrewProvider())
            writeHttpResponse(clientOut, 403, "Forbidden", "text/html; charset=utf-8", html.toByteArray(StandardCharsets.UTF_8))
            return
        }
        forwardAndSanitizeHttp(clientOut, method, targetUrl, headers, cfg)
    }

    private fun forwardAndSanitizeHttp(
        out: OutputStream,
        method: String,
        fullUrl: String,
        reqHeaders: Map<String, String>,
        cfg: HtmlDomSanitizer.Config,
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
            }

            val status = conn.responseCode
            val statusMsg = conn.responseMessage ?: "OK"
            val contentType = conn.contentType ?: "application/octet-stream"
            val lowerCt = contentType.lowercase(Locale.US)
            val location = conn.getHeaderField("Location")

            if (status in 300..399 && !location.isNullOrBlank()) {
                val resp = "HTTP/1.1 $status $statusMsg\r\nLocation: $location\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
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

            val finalBytes = if (lowerCt.contains("text/html") && rawBytes.isNotEmpty()) {
                val rawHtml = String(rawBytes, StandardCharsets.UTF_8)
                HtmlDomSanitizer.sanitizeHtml(rawHtml, cfg).toByteArray(StandardCharsets.UTF_8)
            } else {
                rawBytes
            }

            writeHttpResponse(out, status, statusMsg, contentType, finalBytes)
        } catch (_: Exception) {
            writeHttpResponse(out, 502, "Bad Gateway", "text/plain", ByteArray(0))
        } finally {
            try { conn?.disconnect() } catch (_: Exception) {}
        }
    }

    private fun writeHttpResponse(
        out: OutputStream,
        status: Int,
        reason: String,
        contentType: String,
        body: ByteArray,
    ) {
        val header = "HTTP/1.1 $status $reason\r\n" +
            "Content-Type: $contentType\r\n" +
            "Content-Length: ${body.size}\r\n" +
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
