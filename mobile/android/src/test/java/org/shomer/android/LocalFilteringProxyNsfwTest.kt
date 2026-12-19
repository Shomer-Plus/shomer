package org.shomer.android

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.util.concurrent.atomic.AtomicInteger
import java.util.zip.CRC32
import java.util.zip.Deflater

/**
 * End-to-end loopback JVM verification of [LocalFilteringProxy] + [NsfwVisionEngine] (Issue #169).
 *
 * Spins up an ephemeral loopback mock upstream HTTP server and a real [LocalFilteringProxy]
 * instance on port 0 to verify:
 * 1. Flagged non-allowlisted `image/jpeg`, `image/png`, `image/webp` responses are replaced with
 *    [NsfwVisionGuard.BLOCKED_IMAGE_PLACEHOLDER_SVG] before reaching the browser.
 * 2. Safe images pass through intact.
 * 3. Repeat flagged images hit the LRU SHA-256 cache without re-invoking the classifier.
 * 4. Allowlisted `Referer` requests bypass vision inspection cleanly.
 * 5. Missing `.tflite` weights ([NsfwVisionGuard.UnavailableClassifier]) fall back gracefully with 0 crashes.
 */
class LocalFilteringProxyNsfwTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private data class MockResponse(val contentType: String, val body: ByteArray)

    private data class ProxyHttpResponse(
        val statusLine: String,
        val contentType: String,
        val body: ByteArray,
    )

    private fun makeFakePng(width: Int, height: Int, tag: Byte): ByteArray {
        val bytes = ByteArray(5_000) { tag }
        bytes[0] = 0x89.toByte(); bytes[1] = 0x50; bytes[2] = 0x4E; bytes[3] = 0x47
        bytes[4] = 0x0D; bytes[5] = 0x0A; bytes[6] = 0x1A; bytes[7] = 0x0A
        bytes[16] = ((width ushr 24) and 0xFF).toByte()
        bytes[17] = ((width ushr 16) and 0xFF).toByte()
        bytes[18] = ((width ushr 8) and 0xFF).toByte()
        bytes[19] = (width and 0xFF).toByte()
        bytes[20] = ((height ushr 24) and 0xFF).toByte()
        bytes[21] = ((height ushr 16) and 0xFF).toByte()
        bytes[22] = ((height ushr 8) and 0xFF).toByte()
        bytes[23] = (height and 0xFF).toByte()
        return bytes
    }

    private fun startMockUpstream(routes: Map<String, MockResponse>): ServerSocket {
        val server = ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"))
        val t = Thread({
            while (!server.isClosed) {
                try {
                    val sock = server.accept()
                    Thread({
                        try {
                            sock.soTimeout = 5_000
                            val reader = BufferedInputStream(sock.getInputStream())
                            val reqLine = readLine(reader) ?: return@Thread
                            val path = reqLine.split(" ").getOrNull(1) ?: "/"
                            while (true) {
                                val line = readLine(reader) ?: break
                                if (line.isEmpty()) break
                            }
                            val resp = routes[path] ?: MockResponse("text/plain", "not found".toByteArray())
                            val header = "HTTP/1.1 200 OK\r\n" +
                                "Content-Type: ${resp.contentType}\r\n" +
                                "Content-Length: ${resp.body.size}\r\n" +
                                "Connection: close\r\n\r\n"
                            val out = sock.getOutputStream()
                            out.write(header.toByteArray(StandardCharsets.UTF_8))
                            out.write(resp.body)
                            out.flush()
                        } catch (_: Exception) {
                        } finally {
                            try { sock.close() } catch (_: Exception) {}
                        }
                    }, "MockUpstreamWorker").apply {
                        isDaemon = true
                        start()
                    }
                } catch (_: Exception) {
                    break
                }
            }
        }, "MockUpstreamAccept")
        t.isDaemon = true
        t.start()
        return server
    }

    private fun sendProxyGet(proxyPort: Int, targetUrl: String, referer: String? = null): ProxyHttpResponse {
        Socket("127.0.0.1", proxyPort).use { sock ->
            sock.soTimeout = 5_000
            val out = sock.getOutputStream()
            val req = buildString {
                append("GET ").append(targetUrl).append(" HTTP/1.1\r\n")
                append("Host: 127.0.0.1\r\n")
                if (referer != null) {
                    append("Referer: ").append(referer).append("\r\n")
                }
                append("Connection: close\r\n\r\n")
            }
            out.write(req.toByteArray(StandardCharsets.UTF_8))
            out.flush()

            val input = BufferedInputStream(sock.getInputStream())
            val statusLine = readLine(input) ?: ""
            var contentType = ""
            while (true) {
                val line = readLine(input) ?: break
                if (line.isEmpty()) break
                if (line.startsWith("Content-Type:", ignoreCase = true)) {
                    contentType = line.substringAfter(':').trim()
                }
            }
            val body = input.readBytes()
            return ProxyHttpResponse(statusLine, contentType, body)
        }
    }

    private fun readLine(input: BufferedInputStream): String? {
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

    @Test
    fun proxyReplacesFlaggedImagesPassesSafeAndAllowlistedImagesAndCachesVerdicts() {
        val unsafePng = makeFakePng(400, 300, tag = 0x11)
        val safeJpeg = ByteArray(5_000) { 0x22 }
        val svgBody = "<svg><circle r='5'/></svg>".toByteArray(StandardCharsets.UTF_8)

        val upstream = startMockUpstream(
            mapOf(
                "/unsafe.png" to MockResponse("image/png", unsafePng),
                "/safe.jpg" to MockResponse("image/jpeg", safeJpeg),
                "/icon.svg" to MockResponse("image/svg+xml", svgBody),
            ),
        )
        val classifierCalls = AtomicInteger(0)
        val blockedEvents = AtomicInteger(0)
        val visionEngine = NsfwVisionEngine(
            classifier = { bytes, _ ->
                classifierCalls.incrementAndGet()
                if (bytes.contentEquals(unsafePng)) {
                    NsfwVisionGuard.NsfwScores(0f, 0.05f, 0.05f, 0.85f, 0.05f)
                } else {
                    NsfwVisionGuard.NsfwScores(0.05f, 0f, 0.94f, 0.005f, 0.005f)
                }
            },
        )
        val proxy = LocalFilteringProxy(
            caManager = LocalCaManager(tempFolder.newFolder("ca")),
            configProvider = {
                HtmlDomSanitizer.Config(
                    blockImages = false,
                    blockVideos = false,
                    blockAds = false,
                    allowedDomains = setOf("dirshu.co.il"),
                )
            },
            isCaTrustedProvider = { false },
            isHebrewProvider = { true },
            onBlockedEvent = { blockedEvents.incrementAndGet() },
            nsfwVisionEngine = visionEngine,
            nsfwTierProvider = { NsfwVisionGuard.ProtectionTier.FAMILY },
            proxyPort = 0,
        )

        try {
            assertTrue(proxy.start())
            val upBase = "http://127.0.0.1:${upstream.localPort}"

            // 1. Flagged PNG -> replaced with SVG placeholder
            val r1 = sendProxyGet(proxy.boundPort, "$upBase/unsafe.png")
            assertTrue(r1.statusLine.contains("200"))
            assertTrue(r1.contentType.startsWith("image/svg+xml"))
            assertEquals(NsfwVisionGuard.BLOCKED_IMAGE_PLACEHOLDER_SVG, String(r1.body, StandardCharsets.UTF_8))
            assertEquals(1, blockedEvents.get())
            assertEquals(1, classifierCalls.get())

            // 2. Repeat flagged PNG -> blocked from LRU SHA-256 cache (still 1 classifier call!)
            val r2 = sendProxyGet(proxy.boundPort, "$upBase/unsafe.png")
            assertTrue(r2.contentType.startsWith("image/svg+xml"))
            assertEquals(2, blockedEvents.get())
            assertEquals(1, classifierCalls.get())

            // 3. Safe JPEG -> passed through intact
            val r3 = sendProxyGet(proxy.boundPort, "$upBase/safe.jpg")
            assertEquals("image/jpeg", r3.contentType)
            assertArrayEquals(safeJpeg, r3.body)
            assertEquals(2, classifierCalls.get())

            // 4. SVG is never sent to classifier
            val r4 = sendProxyGet(proxy.boundPort, "$upBase/icon.svg")
            assertEquals("image/svg+xml", r4.contentType)
            assertArrayEquals(svgBody, r4.body)
            assertEquals(2, classifierCalls.get())

            // 5. Allowlisted Referer (dirshu.co.il) bypasses NSFW classifier completely
            val r5 = sendProxyGet(proxy.boundPort, "$upBase/unsafe.png", referer = "https://www.dirshu.co.il/lesson")
            assertEquals("image/png", r5.contentType)
            assertArrayEquals(unsafePng, r5.body)
            assertEquals(2, classifierCalls.get())
        } finally {
            proxy.stop()
            visionEngine.close()
            try { upstream.close() } catch (_: Exception) {}
        }
    }

    @Test
    fun proxyFallsBackGracefullyWhenOptionalTfliteWeightsAreAbsent() {
        val webpBody = ByteArray(5_000) { 0x33 }
        val upstream = startMockUpstream(
            mapOf("/photo.webp" to MockResponse("image/webp", webpBody)),
        )
        val blockedEvents = AtomicInteger(0)
        val visionEngine = NsfwVisionEngine(classifier = NsfwVisionGuard.UnavailableClassifier)
        val proxy = LocalFilteringProxy(
            caManager = LocalCaManager(tempFolder.newFolder("ca2")),
            configProvider = { HtmlDomSanitizer.Config(blockImages = false, blockAds = false) },
            isCaTrustedProvider = { false },
            isHebrewProvider = { true },
            onBlockedEvent = { blockedEvents.incrementAndGet() },
            nsfwVisionEngine = visionEngine,
            nsfwTierProvider = { NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER },
            proxyPort = 0,
        )

        try {
            assertTrue(proxy.start())
            val resp = sendProxyGet(proxy.boundPort, "http://127.0.0.1:${upstream.localPort}/photo.webp")
            assertTrue(resp.statusLine.contains("200"))
            assertEquals("image/webp", resp.contentType)
            assertArrayEquals(webpBody, resp.body)
            assertEquals(0, blockedEvents.get())
        } finally {
            proxy.stop()
            visionEngine.close()
            try { upstream.close() } catch (_: Exception) {}
        }
    }

    private fun makeEncodedTestPng(width: Int, height: Int, pixelAt: (Int, Int) -> Int): ByteArray {
        val scanlines = ByteArray(height * (1 + width * 3))
        var pos = 0
        for (y in 0 until height) {
            scanlines[pos++] = 0
            for (x in 0 until width) {
                val base = pixelAt(x, y)
                val r = (((base ushr 16) and 0xFF) + ((x * 7 + y * 13) % 5) - 2).coerceIn(0, 255)
                val g = (((base ushr 8) and 0xFF) + ((x * 11 + y * 3) % 5) - 2).coerceIn(0, 255)
                val b = ((base and 0xFF) + ((x * 5 + y * 17) % 5) - 2).coerceIn(0, 255)
                scanlines[pos++] = r.toByte()
                scanlines[pos++] = g.toByte()
                scanlines[pos++] = b.toByte()
            }
        }
        val deflater = Deflater(Deflater.BEST_SPEED)
        deflater.setInput(scanlines)
        deflater.finish()
        val idatOut = ByteArrayOutputStream()
        val buf = ByteArray(4096)
        while (!deflater.finished()) {
            val n = deflater.deflate(buf)
            if (n > 0) idatOut.write(buf, 0, n)
        }
        deflater.end()

        fun be32(v: Int) = byteArrayOf(
            ((v ushr 24) and 0xFF).toByte(),
            ((v ushr 16) and 0xFF).toByte(),
            ((v ushr 8) and 0xFF).toByte(),
            (v and 0xFF).toByte(),
        )
        fun writeChunk(out: ByteArrayOutputStream, type: String, data: ByteArray) {
            val t = type.toByteArray(Charsets.US_ASCII)
            val crc = CRC32().apply { update(t); update(data) }.value.toInt()
            out.write(be32(data.size))
            out.write(t)
            out.write(data)
            out.write(be32(crc))
        }
        val out = ByteArrayOutputStream()
        out.write(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))
        val ihdr = ByteArray(13).apply {
            System.arraycopy(be32(width), 0, this, 0, 4)
            System.arraycopy(be32(height), 0, this, 4, 4)
            this[8] = 8
            this[9] = 2
        }
        writeChunk(out, "IHDR", ihdr)
        writeChunk(out, "IDAT", idatOut.toByteArray())
        if (out.size() + 12 < NsfwVisionGuard.MIN_INSPECT_BYTES) {
            val padLen = NsfwVisionGuard.MIN_INSPECT_BYTES - out.size() + 64
            writeChunk(out, "tEXt", ("Comment\u0000" + "x".repeat(padLen)).toByteArray(Charsets.ISO_8859_1))
        }
        writeChunk(out, "IEND", ByteArray(0))
        return out.toByteArray()
    }

    @Test
    fun proxyDefaultActiveVisionEngineBlocksHighSkinPassesSafeAndBypassesSafetyMustAllowDomains() {
        val skinColor = (0xFF shl 24) or (224 shl 16) or (168 shl 8) or 132
        val darkBg = (0xFF shl 24) or (28 shl 16) or (36 shl 8) or 52
        val skyBlue = (0xFF shl 24) or (70 shl 16) or (145 shl 8) or 225
        val grassGreen = (0xFF shl 24) or (62 shl 16) or (150 shl 8) or 74

        val highSkinPng = makeEncodedTestPng(256, 256) { x, y ->
            if (x in 20..236 && y in 20..236) skinColor else darkBg
        }
        val safeLandscapePng = makeEncodedTestPng(256, 256) { _, y ->
            if (y < 128) skyBlue else grassGreen
        }
        val corruptJpeg = ByteArray(5_000) { 0x55 }.also {
            it[0] = 0xFF.toByte(); it[1] = 0xD8.toByte()
        }

        val upstream = startMockUpstream(
            mapOf(
                "/highskin.png" to MockResponse("image/png", highSkinPng),
                "/landscape.png" to MockResponse("image/png", safeLandscapePng),
                "/corrupt.jpg" to MockResponse("image/jpeg", corruptJpeg),
            ),
        )
        val blockedEvents = AtomicInteger(0)
        // Note: nsfwVisionEngine is intentionally omitted (null) -> uses active default PixelHeuristicNsfwClassifier!
        // Note: allowedDomains is empty -> SAFETY_MUST_ALLOW (dirshu.co.il, gov.il) MUST still bypass!
        val proxy = LocalFilteringProxy(
            caManager = LocalCaManager(tempFolder.newFolder("ca3")),
            configProvider = {
                HtmlDomSanitizer.Config(
                    blockImages = false,
                    blockVideos = false,
                    blockAds = false,
                    allowedDomains = emptySet(),
                )
            },
            isCaTrustedProvider = { false },
            isHebrewProvider = { true },
            onBlockedEvent = { blockedEvents.incrementAndGet() },
            nsfwTierProvider = { NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER },
            proxyPort = 0,
        )

        try {
            assertTrue(proxy.start())
            val upBase = "http://127.0.0.1:${upstream.localPort}"

            // 1. High-skin PNG blocked by active default classifier
            val r1 = sendProxyGet(proxy.boundPort, "$upBase/highskin.png")
            assertTrue(r1.contentType.startsWith("image/svg+xml"))
            assertEquals(NsfwVisionGuard.BLOCKED_IMAGE_PLACEHOLDER_SVG, String(r1.body, StandardCharsets.UTF_8))
            assertEquals(1, blockedEvents.get())

            // 2. Safe landscape PNG passed through intact
            val r2 = sendProxyGet(proxy.boundPort, "$upBase/landscape.png")
            assertEquals("image/png", r2.contentType)
            assertArrayEquals(safeLandscapePng, r2.body)

            // 3. SAFETY_MUST_ALLOW referer (gov.il & dirshu.co.il) bypasses even with empty allowedDomains
            val r3 = sendProxyGet(proxy.boundPort, "$upBase/highskin.png", referer = "https://www.gov.il/he/pages/home")
            assertEquals("image/png", r3.contentType)
            assertArrayEquals(highSkinPng, r3.body)

            val r4 = sendProxyGet(proxy.boundPort, "$upBase/highskin.png", referer = "https://www.dirshu.co.il/torah")
            assertEquals("image/png", r4.contentType)
            assertArrayEquals(highSkinPng, r4.body)

            // 4. Corrupt JPEG fails open gracefully (no crash, original bytes returned)
            val r5 = sendProxyGet(proxy.boundPort, "$upBase/corrupt.jpg")
            assertEquals("image/jpeg", r5.contentType)
            assertArrayEquals(corruptJpeg, r5.body)
        } finally {
            proxy.stop()
            try { upstream.close() } catch (_: Exception) {}
        }
    }
}
