package org.shomer.android

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.nio.charset.StandardCharsets
import java.util.Random
import java.util.zip.CRC32
import java.util.zip.Deflater
import java.util.zip.GZIPOutputStream

/**
 * Deep Android Adversarial Red-Team Simulation Suite.
 *
 * Hammers all 8 core pure-Kotlin defense engines under hostile / obfuscated / fuzzed inputs:
 * 1. HtmlDomSanitizer (obfuscated SERP ads, AI Overview/Mode, Google tabs, YouTube Shorts, base64 images)
 * 2. AppGuardMatcher + BypassAppFirewallCatalog (all 19 bypass browsers/VPNs + 16 app stores + query param isolation)
 * 3. BlocklistSyncManager (poisoned feeds targeting SAFETY_MUST_ALLOW, SHA-256 tampering, path traversal)
 * 4. DnsPacketProcessor (150+ fuzz packets + 100+ SafeSearch VIP, Type 64/65 suppression, TTL <= 10s clamping)
 * 5. NsfwVisionGuard + PixelHeuristicNsfwClassifier (adversarial corrupt bytes, skin-density matrix, allowlist bypass)
 * 6. ProminentDisclosurePolicy (strict Play Store consent-gate enforcement & zero-bypass invariants)
 */
class OvernightRedTeamSimulationTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun gzip(text: String): ByteArray {
        val baos = ByteArrayOutputStream()
        GZIPOutputStream(baos).use { it.write(text.toByteArray(StandardCharsets.UTF_8)) }
        return baos.toByteArray()
    }

    private fun buildDnsQuery(
        domain: String,
        qtype: Int = DnsPacketProcessor.QTYPE_A,
        txId: Int = 0x55AA,
        flagsHigh: Int = 0x01,
    ): ByteArray {
        val labels = if (domain.isEmpty()) emptyList() else domain.split(".")
        val qnameBytes = mutableListOf<Byte>()
        for (label in labels) {
            qnameBytes.add(label.length.toByte())
            for (ch in label) qnameBytes.add(ch.code.toByte())
        }
        qnameBytes.add(0)
        val out = ByteArray(12 + qnameBytes.size + 4)
        out[0] = ((txId ushr 8) and 0xFF).toByte()
        out[1] = (txId and 0xFF).toByte()
        out[2] = flagsHigh.toByte()
        out[3] = 0x00
        out[4] = 0x00
        out[5] = 0x01
        for (i in qnameBytes.indices) out[12 + i] = qnameBytes[i]
        val qtypeOff = 12 + qnameBytes.size
        out[qtypeOff] = ((qtype ushr 8) and 0xFF).toByte()
        out[qtypeOff + 1] = (qtype and 0xFF).toByte()
        out[qtypeOff + 2] = 0x00
        out[qtypeOff + 3] = 0x01
        return out
    }

    private fun wrapIpv4Udp(dns: ByteArray, dstPort: Int = 53): ByteArray {
        val udpLen = 8 + dns.size
        val totalLen = 20 + udpLen
        val pkt = ByteArray(totalLen)
        pkt[0] = 0x45.toByte()
        pkt[2] = ((totalLen ushr 8) and 0xFF).toByte()
        pkt[3] = (totalLen and 0xFF).toByte()
        pkt[9] = 17
        pkt[12] = 10; pkt[13] = 215.toByte(); pkt[14] = 173.toByte(); pkt[15] = 1
        pkt[16] = 10; pkt[17] = 215.toByte(); pkt[18] = 173.toByte(); pkt[19] = 2
        pkt[20] = 0xC1.toByte(); pkt[21] = 0x11
        pkt[22] = ((dstPort ushr 8) and 0xFF).toByte()
        pkt[23] = (dstPort and 0xFF).toByte()
        pkt[24] = ((udpLen ushr 8) and 0xFF).toByte()
        pkt[25] = (udpLen and 0xFF).toByte()
        System.arraycopy(dns, 0, pkt, 28, dns.size)
        return pkt
    }

    private fun wrapIpv6Udp(dns: ByteArray, dstPort: Int = 53): ByteArray {
        val udpLen = 8 + dns.size
        val pkt = ByteArray(40 + udpLen)
        pkt[0] = 0x60.toByte()
        pkt[4] = ((udpLen ushr 8) and 0xFF).toByte()
        pkt[5] = (udpLen and 0xFF).toByte()
        pkt[6] = 17
        pkt[7] = 64
        pkt[8] = 0xFD.toByte(); pkt[23] = 1
        pkt[24] = 0xFD.toByte(); pkt[39] = 2
        pkt[40] = 0xC2.toByte(); pkt[41] = 0x22
        pkt[42] = ((dstPort ushr 8) and 0xFF).toByte()
        pkt[43] = (dstPort and 0xFF).toByte()
        pkt[44] = ((udpLen ushr 8) and 0xFF).toByte()
        pkt[45] = (udpLen and 0xFF).toByte()
        System.arraycopy(dns, 0, pkt, 48, dns.size)
        return pkt
    }

    private fun buildSyntheticDnsResponseWithTtl(domain: String, ttlSeconds: Int, includeEdnsOpt: Boolean = true): ByteArray {
        val query = buildDnsQuery(domain, DnsPacketProcessor.QTYPE_A)
        val optLen = if (includeEdnsOpt) 11 else 0
        val resp = ByteArray(query.size + 16 + optLen)
        System.arraycopy(query, 0, resp, 0, query.size)
        resp[2] = 0x81.toByte()
        resp[3] = 0x80.toByte()
        resp[7] = 1 // ANCOUNT = 1
        resp[11] = if (includeEdnsOpt) 1 else 0

        var p = query.size
        resp[p++] = 0xC0.toByte(); resp[p++] = 0x0C.toByte()
        resp[p++] = 0; resp[p++] = 1; resp[p++] = 0; resp[p++] = 1
        resp[p++] = ((ttlSeconds ushr 24) and 0xFF).toByte()
        resp[p++] = ((ttlSeconds ushr 16) and 0xFF).toByte()
        resp[p++] = ((ttlSeconds ushr 8) and 0xFF).toByte()
        resp[p++] = (ttlSeconds and 0xFF).toByte()
        resp[p++] = 0; resp[p++] = 4
        resp[p++] = 93; resp[p++] = 184.toByte(); resp[p++] = 216.toByte(); resp[p++] = 34

        if (includeEdnsOpt) {
            resp[p++] = 0x00
            resp[p++] = 0; resp[p++] = 41
            resp[p++] = 0x04; resp[p++] = 0xD0.toByte()
            resp[p++] = 0x00; resp[p++] = 0x00; resp[p++] = 0x80.toByte(); resp[p++] = 0x00
            resp[p++] = 0; resp[p] = 0
        }
        return resp
    }

    private fun encodeSyntheticPng(width: Int, height: Int, pixelAt: (x: Int, y: Int) -> Int): ByteArray {
        val scanlines = ByteArray(height * (1 + width * 3))
        var pos = 0
        for (y in 0 until height) {
            scanlines[pos++] = 0
            for (x in 0 until width) {
                val base = pixelAt(x, y)
                scanlines[pos++] = ((base ushr 16) and 0xFF).toByte()
                scanlines[pos++] = ((base ushr 8) and 0xFF).toByte()
                scanlines[pos++] = (base and 0xFF).toByte()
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

        val out = ByteArrayOutputStream()
        out.write(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))
        val ihdr = ByteArray(13)
        writeBe32(ihdr, 0, width)
        writeBe32(ihdr, 4, height)
        ihdr[8] = 8
        ihdr[9] = 2
        writePngChunk(out, "IHDR", ihdr)
        writePngChunk(out, "IDAT", idatOut.toByteArray())
        if (out.size() + 12 < NsfwVisionGuard.MIN_INSPECT_BYTES) {
            val padLen = NsfwVisionGuard.MIN_INSPECT_BYTES - out.size() + 64
            val textData = ("Comment\u0000" + "z".repeat(padLen)).toByteArray(Charsets.ISO_8859_1)
            writePngChunk(out, "tEXt", textData)
        }
        writePngChunk(out, "IEND", ByteArray(0))
        return out.toByteArray()
    }

    private fun writePngChunk(out: ByteArrayOutputStream, type: String, data: ByteArray) {
        val lenBytes = ByteArray(4)
        writeBe32(lenBytes, 0, data.size)
        val typeBytes = type.toByteArray(Charsets.US_ASCII)
        val crc = CRC32().apply {
            update(typeBytes)
            update(data)
        }.value.toInt()
        val crcBytes = ByteArray(4)
        writeBe32(crcBytes, 0, crc)
        out.write(lenBytes)
        out.write(typeBytes)
        out.write(data)
        out.write(crcBytes)
    }

    private fun writeBe32(dst: ByteArray, offset: Int, value: Int) {
        dst[offset] = ((value ushr 24) and 0xFF).toByte()
        dst[offset + 1] = ((value ushr 16) and 0xFF).toByte()
        dst[offset + 2] = ((value ushr 8) and 0xFF).toByte()
        dst[offset + 3] = (value and 0xFF).toByte()
    }

    private fun rgb(r: Int, g: Int, b: Int): Int = (0xFF shl 24) or (r shl 16) or (g shl 8) or b

    // =========================================================================
    // 1. Adversarial Google Search HTML + YouTube Shorts + Base64 Sanitization
    // =========================================================================

    @Test
    fun adversarialGoogleSerpHtmlStripsSponsoredAiTabsShortsAndBase64CleanlyBeforeRender() {
        val cfg = HtmlDomSanitizer.Config(
            blockImages = true,
            blockVideos = true,
            blockNews = true,
            blockAiMode = true,
            blockShopping = true,
            blockAds = true,
        )

        val hostileHtml = """
            <!DOCTYPE html><html dir="rtl"><head><script nonce="csp999">window.boot=1;</script></head><body>
              <!-- Classic + Obfuscated Sponsored Cards (Hebrew & English) -->
              <div id="tads"><div><span>ממומן</span><a href="/aclk?sa=L&ai=1">AD_PAYLOAD_TADS</a></div></div>
              <div data-hveid="OBF1"><div><span>ממומן ·</span></div><a href="/aclk?sa=L&adurl=https://evil.shop">AD_PAYLOAD_HEBREW_OBF</a></div>
              <div data-ved="2ahUKEwjOBF2"><div><b>Sponsored result</b></div><a href="https://www.googleadservices.com/pagead/aclk?sa=L">AD_PAYLOAD_EN_OBF</a></div>
              <div class="mnr-c"><span>תוצאה ממומנת</span><a href="/pcs/click?x=1">AD_PAYLOAD_MNR</a></div>
              <div class="pla-unit"><span>AD_PAYLOAD_SHOPPING_CAROUSEL</span></div>
              <ins class="adsbygoogle">AD_PAYLOAD_ADSENSE</ins>
              <script src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"></script>

              <!-- AI Overview & AI Mode -->
              <div data-attrid="ai_overview"><div>AI_PAYLOAD_OVERVIEW</div></div>
              <section aria-label="סקירת AI"><div>AI_PAYLOAD_HEBREW_OVERVIEW</div></section>
              <div data-ai-overview="1"><p>AI_PAYLOAD_ATTR</p></div>
              <a href="/search?q=torah&udm=50">TAB_PAYLOAD_AI_MODE</a>

              <!-- Google Search Blocked Tabs (Images, Videos, Short Videos, News, Shopping) -->
              <a href="/search?q=jerusalem&tbm=isch">TAB_PAYLOAD_IMAGES_TBM</a>
              <a href="/search?q=jerusalem&udm=2">TAB_PAYLOAD_IMAGES_UDM</a>
              <a href="/search?q=jerusalem&tbm=vid">TAB_PAYLOAD_VIDEOS_TBM</a>
              <a href="/search?q=jerusalem&udm=7">TAB_PAYLOAD_VIDEOS_UDM</a>
              <a href="/search?q=jerusalem&udm=39">TAB_PAYLOAD_SHORT_VIDEOS</a>
              <a href="/search?q=jerusalem&tbm=nws">TAB_PAYLOAD_NEWS</a>
              <a href="/search?q=jerusalem&tbm=shop">TAB_PAYLOAD_SHOPPING_TBM</a>
              <a href="/search?q=jerusalem&udm=28">TAB_PAYLOAD_SHOPPING_UDM</a>

              <!-- YouTube Shorts & Embedded Video -->
              <ytd-reel-shelf-renderer><div>YT_SHORTS_DESKTOP_PAYLOAD</div></ytd-reel-shelf-renderer>
              <ytm-reel-shelf-renderer><div>YT_SHORTS_MOBILE_PAYLOAD</div></ytm-reel-shelf-renderer>
              <a href="https://www.youtube.com/shorts/dQw4w9WgXcQ">YT_SHORTS_LINK_PAYLOAD</a>
              <iframe src="https://www.youtube.com/embed/abc123">YT_IFRAME_PAYLOAD</iframe>
              <video controls><source src="clip.mp4">VIDEO_TAG_PAYLOAD</video>

              <!-- Base64 Inline Images & Picture Tags -->
              <img src="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2w==" alt="INLINE_IMG_PAYLOAD" />
              <div style="background-image:url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==)">BG_DIV</div>
              <picture><source srcset="hero.webp"><img src="hero.jpg" /></picture>

              <!-- Legitimate Organic Content MUST Survive Intact -->
              <div data-hveid="ORGANIC1">
                <h3>שיעור דף יומי - דרשו</h3>
                <p>מאמר אקדמי שמסביר מה ההבדל בין תוכן אורגני לתוכן ממומן ברשת.</p>
                <a href="https://www.dirshu.co.il/daf-yomi">קישור אורגני כשר</a>
              </div>
            </body></html>
        """.trimIndent()

        val cleaned = HtmlDomSanitizer.sanitizeHtml(hostileHtml, cfg)

        // Assert 100% of adversarial payloads are stripped BEFORE render
        val mustBeStripped = listOf(
            "AD_PAYLOAD_TADS",
            "AD_PAYLOAD_HEBREW_OBF",
            "AD_PAYLOAD_EN_OBF",
            "AD_PAYLOAD_MNR",
            "AD_PAYLOAD_SHOPPING_CAROUSEL",
            "AD_PAYLOAD_ADSENSE",
            "pagead2.googlesyndication.com",
            "AI_PAYLOAD_OVERVIEW",
            "AI_PAYLOAD_HEBREW_OVERVIEW",
            "AI_PAYLOAD_ATTR",
            "TAB_PAYLOAD_AI_MODE",
            "TAB_PAYLOAD_IMAGES_TBM",
            "TAB_PAYLOAD_IMAGES_UDM",
            "TAB_PAYLOAD_VIDEOS_TBM",
            "TAB_PAYLOAD_VIDEOS_UDM",
            "TAB_PAYLOAD_SHORT_VIDEOS",
            "TAB_PAYLOAD_NEWS",
            "TAB_PAYLOAD_SHOPPING_TBM",
            "TAB_PAYLOAD_SHOPPING_UDM",
            "YT_SHORTS_DESKTOP_PAYLOAD",
            "YT_SHORTS_MOBILE_PAYLOAD",
            "YT_SHORTS_LINK_PAYLOAD",
            "YT_IFRAME_PAYLOAD",
            "VIDEO_TAG_PAYLOAD",
            "data:image/jpeg;base64",
            "data:image/png;base64",
            "<img",
            "<picture",
            "<video",
        )
        for (marker in mustBeStripped) {
            assertFalse("Adversarial marker '$marker' leaked into sanitized HTML!", cleaned.contains(marker))
        }

        // Assert legitimate organic content & CSP nonce-aware DOM guard survived
        assertTrue(cleaned.contains("שיעור דף יומי - דרשו"))
        assertTrue(cleaned.contains("קישור אורגני כשר"))
        assertTrue(cleaned.contains("nonce=\"csp999\""))

        // Pre-fetch YouTube Shorts URL block
        assertEquals(
            "youtube_shorts_blocked",
            HtmlDomSanitizer.getBlockReasonForUrl("https://m.youtube.com/shorts/abc123", cfg, isMainFrame = true),
        )
    }

    @Test
    fun googleSearchUrlParamBoundaryPreventsUdmPrefixFalsePositives() {
        // udm=28 (Shopping) must NOT trigger blockImages (udm=2) when blockShopping=false
        assertFalse(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                rawUrl = "https://www.google.com/search?q=books&udm=28",
                blockImages = true,
                blockVideos = false,
                blockNews = false,
                blockAiMode = false,
                blockShopping = false,
            ),
        )
        // udm=39 (Short Videos) must NOT trigger blockShopping (udm=3) when blockVideos=false
        assertFalse(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                rawUrl = "https://www.google.com/search?q=lecture&udm=39",
                blockImages = false,
                blockVideos = false,
                blockNews = false,
                blockAiMode = false,
                blockShopping = true,
            ),
        )
        // Exact params MUST still block
        assertTrue(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                rawUrl = "https://www.google.co.il/search?q=test&udm=2&hl=iw",
                blockImages = true,
                blockVideos = false,
                blockNews = false,
                blockAiMode = false,
                blockShopping = false,
            ),
        )
        assertTrue(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                rawUrl = "https://www.google.co.il/search?q=test&udm=39",
                blockImages = false,
                blockVideos = true,
                blockNews = false,
                blockAiMode = false,
                blockShopping = false,
            ),
        )
    }

    // =========================================================================
    // 2. All 19 Bypass Browsers/VPNs + All 16 App Stores Firewall Matrix
    // =========================================================================

    @Test
    fun all19BypassAppsAndAll16AppStoresAre100PercentBlockedAcrossTiersWhileEssentialsStaySafe() {
        val allBypassApps = BypassAppFirewallCatalog.HIGH_RISK_BYPASS_PACKAGES
        val allAppStores = AppGuardMatcher.APP_STORE_PACKAGES + AppGuardMatcher.THIRD_PARTY_APP_STORE_PACKAGES

        assertEquals("Expected exact catalog of 19 bypass browsers/VPNs", 19, allBypassApps.size)
        assertEquals("Expected exact catalog of 16 OEM + 3rd-party app stores", 16, allAppStores.size)

        // Every single one of the 19 bypass apps must be flagged by BypassAppFirewallCatalog
        for (pkg in allBypassApps) {
            assertTrue("Bypass catalog missed $pkg", BypassAppFirewallCatalog.isHighRiskBypassApp(pkg))
            assertTrue("Bypass catalog case-sensitivity bug on $pkg", BypassAppFirewallCatalog.isHighRiskBypassApp("  ${pkg.uppercase()}  "))
        }

        // Across kosher, strict, and family tiers:
        // - 100% of 19 bypass browsers/VPNs MUST be blocked
        // - 100% of 16 app stores MUST be blocked when hideAppStore=true
        for (tier in listOf("kosher", "strict", "family")) {
            val blockedWithStoreLock = AppGuardMatcher.defaultOfflineBlockedPackages(
                policyLevel = tier,
                hideAppStore = true,
                hasSyncedServerPackages = true,
            )
            for (bypassPkg in allBypassApps) {
                assertTrue(
                    "Bypass app $bypassPkg NOT blocked on tier=$tier!",
                    AppGuardMatcher.shouldBlockAppPackage(bypassPkg, blockedWithStoreLock),
                )
            }
            for (storePkg in allAppStores) {
                assertTrue(
                    "App store $storePkg NOT blocked on tier=$tier with hideAppStore=true!",
                    AppGuardMatcher.shouldBlockAppPackage(storePkg, blockedWithStoreLock),
                )
            }

            // Anti-lockout: critical OS/Shomer/essential apps MUST NEVER be blocked
            for (safePkg in listOf("org.shomer.protection", "com.android.settings", "com.android.chrome", "com.whatsapp", "com.waze")) {
                assertFalse(
                    "Essential app $safePkg was falsely blocked on tier=$tier!",
                    AppGuardMatcher.shouldBlockAppPackage(safePkg, blockedWithStoreLock),
                )
            }
        }
    }

    // =========================================================================
    // 3. SAFETY_MUST_ALLOW Feed Poisoning Defense & Cryptographic Integrity
    // =========================================================================

    @Test
    fun safetyMustAllowDomainsSurvivePoisonedFeedInjectionAndTamperedSha256IsRejected() {
        val expectedMustAllow = setOf(
            "dirshu.co.il",
            "gov.il",
            "google.com",
            "google.co.il",
            "whatsapp.net",
            "shomer-plus.onrender.com",
        )
        assertEquals(expectedMustAllow, BlocklistSyncManager.SAFETY_MUST_ALLOW)

        // Attacker crafts a malicious gzipped blocklist injecting exact, wildcard, uppercase,
        // trailing-dot, and www. variants of every SAFETY_MUST_ALLOW domain alongside real malware.
        val poisonedText = buildString {
            for (safe in expectedMustAllow) {
                append(safe).append('\n')
                append("*.").append(safe).append('\n')
                append(safe.uppercase()).append(".\n")
                append("www.").append(safe).append('\n')
            }
            append("evil-phishing-payload.xyz\n")
            append("adservice.google.com\n")
        }
        val poisonedGz = gzip(poisonedText)
        val sha = BlocklistSyncManager.sha256Hex(poisonedGz)
        val manifest = """
            {
              "schemaVersion": 1,
              "generatedAt": "2026-12-20T05:00:00.000Z",
              "totalDomains": 30,
              "packs": [{
                "category": "malware_tif",
                "fileName": "malware_tif.txt.gz",
                "domainCount": 30,
                "gzipBytes": ${poisonedGz.size},
                "sha256": "$sha",
                "sourceName": "PoisonedFeedTest",
                "sourceUrl": "https://attacker.invalid/malware.txt.gz"
              }]
            }
        """.trimIndent()

        val base = "https://redteam.test/blocklists-latest"
        val manager = BlocklistSyncManager(
            cacheDir = tempFolder.newFolder("redteam_poison"),
            releaseBaseUrl = base,
            fetcher = BlocklistSyncManager.PackFetcher { url ->
                when (url) {
                    "$base/manifest.json" -> manifest.toByteArray(StandardCharsets.UTF_8)
                    "$base/malware_tif.txt.gz" -> poisonedGz
                    else -> null
                }
            },
        )

        val res = manager.syncNow(enabledCategories = setOf("malware_tif"), nowMs = 1_000_000L)
        assertTrue(res.success)

        // EVERY SAFETY_MUST_ALLOW domain (and its www. variant) MUST remain unblocked!
        for (safe in expectedMustAllow) {
            assertFalse("SAFETY_MUST_ALLOW violated for $safe!", manager.shouldBlockDomain(safe))
            assertFalse("SAFETY_MUST_ALLOW violated for www.$safe!", manager.shouldBlockDomain("www.$safe"))
        }
        // Legitimate malicious & ad domains in the same pack MUST still be blocked!
        assertTrue(manager.shouldBlockDomain("evil-phishing-payload.xyz"))
        assertTrue(manager.shouldBlockDomain("sub.evil-phishing-payload.xyz"))
        assertTrue(manager.shouldBlockDomain("adservice.google.com"))
    }

    // =========================================================================
    // 4. DNS Packet Fuzzing + 100+ SafeSearch VIP, Type 64/65 & TTL <= 10s
    // =========================================================================

    @Test
    fun dnsFuzzingNeverThrowsAndEnforcesSafeSearchType6465SuppressionAndTtl10sAcross100PlusQueries() {
        val rng = Random(20261220L)

        // Part A: 150 adversarial fuzz packets (random bytes, truncated headers, oversized length param, bad IHL)
        for (i in 0 until 150) {
            val size = rng.nextInt(128)
            val buf = ByteArray(size)
            rng.nextBytes(buf)
            if (i % 3 == 0 && size > 0) buf[0] = 0x45.toByte()
            if (i % 3 == 1 && size > 0) buf[0] = 0x60.toByte()
            // Even when caller passes length > buf.size, parser must never throw!
            val reportedLen = if (i % 5 == 0) size + 32 else size
            DnsPacketProcessor.parseUdpDnsRequest(buf, reportedLen)
            DnsPacketProcessor.clampDnsResponseTtl(buf, maxTtlSeconds = 10)
            if (size >= 2) {
                DnsPacketProcessor.buildNxDomainDnsPayload(buf, size)
                DnsPacketProcessor.buildNoDataDnsPayload(buf, size)
            }
        }

        // Part B: 120 live DNS queries verifying SafeSearch VIP, Type 64/65 NODATA suppression, and TTL <= 10s clamping
        val googleVipV4 = byteArrayOf(216.toByte(), 239.toByte(), 38.toByte(), 120.toByte())
        val bingVipV4 = byteArrayOf(204.toByte(), 79.toByte(), 197.toByte(), 220.toByte())
        val safeSearchHosts = listOf(
            "google.com", "www.google.com", "m.google.com", "google.co.il", "www.google.co.il",
            "google.co.uk", "www.google.fr", "www.google.de", "www.google.ca", "google.com.au",
            "www.youtube.com", "m.youtube.com", "bing.com", "www.bing.com",
        )

        var totalVerifiedQueries = 0

        // 1) SafeSearch A + AAAA + Type 64 (SVCB) + Type 65 (HTTPS) across all hosts (14 * 4 = 56 queries)
        for (host in safeSearchHosts) {
            val isBing = host.contains("bing.com")

            // QTYPE A -> SafeSearch VIP with TTL <= 10s
            val pktA = wrapIpv4Udp(buildDnsQuery(host, DnsPacketProcessor.QTYPE_A))
            val reqA = DnsPacketProcessor.parseUdpDnsRequest(pktA, pktA.size)!!
            val respA = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(reqA, enforceSafeSearch = true, ttlSeconds = 10)!!
            val expectedIp = if (isBing) bingVipV4 else googleVipV4
            assertArrayEquals("Wrong SafeSearch IPv4 VIP for $host", expectedIp, respA.copyOfRange(respA.size - 4, respA.size))
            val ttlOffsetA = respA.size - 10
            val ttlA = ((respA[ttlOffsetA].toInt() and 0xFF) shl 24) or
                ((respA[ttlOffsetA + 1].toInt() and 0xFF) shl 16) or
                ((respA[ttlOffsetA + 2].toInt() and 0xFF) shl 8) or
                (respA[ttlOffsetA + 3].toInt() and 0xFF)
            assertTrue("SafeSearch TTL must be <= 10s for $host, got $ttlA", ttlA in 1..10)
            totalVerifiedQueries++

            // QTYPE AAAA (IPv6)
            val pktAAAA = wrapIpv6Udp(buildDnsQuery(host, DnsPacketProcessor.QTYPE_AAAA))
            val reqAAAA = DnsPacketProcessor.parseUdpDnsRequest(pktAAAA, pktAAAA.size)!!
            val respAAAA = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(reqAAAA, enforceSafeSearch = true, ttlSeconds = 10)!!
            if (isBing) {
                assertEquals(0, respAAAA[7].toInt()) // Bing AAAA -> NODATA
            } else {
                assertEquals(1, respAAAA[7].toInt()) // Google/YT AAAA -> SafeSearch IPv6 VIP
            }
            totalVerifiedQueries++

            // QTYPE 64 (SVCB) & QTYPE 65 (HTTPS) -> MUST return NODATA (ANCOUNT=0, RCODE=0)
            for (qtype in listOf(DnsPacketProcessor.QTYPE_SVCB, DnsPacketProcessor.QTYPE_HTTPS)) {
                val pktSvc = wrapIpv4Udp(buildDnsQuery(host, qtype))
                val reqSvc = DnsPacketProcessor.parseUdpDnsRequest(pktSvc, pktSvc.size)!!
                val respSvc = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(reqSvc, enforceSafeSearch = false)!!
                assertEquals("Type $qtype must return RCODE=0 NODATA", 0, respSvc[3].toInt() and 0x0F)
                assertEquals("Type $qtype must return ANCOUNT=0", 0, respSvc[7].toInt())
                totalVerifiedQueries++
            }
        }

        // 2) 60 upstream DNS responses with huge TTLs (300s..86400s) -> clamped to <= 10s while preserving EDNS0 OPT
        for (i in 1..60) {
            val host = "node-$i.example.org"
            val rawTtl = 300 * i
            val upstreamResp = buildSyntheticDnsResponseWithTtl(host, ttlSeconds = rawTtl, includeEdnsOpt = true)
            val qLen = buildDnsQuery(host, DnsPacketProcessor.QTYPE_A).size
            DnsPacketProcessor.clampDnsResponseTtl(upstreamResp, maxTtlSeconds = 10)

            val ttlPos = qLen + 6
            val clampedTtl = ((upstreamResp[ttlPos].toInt() and 0xFF) shl 24) or
                ((upstreamResp[ttlPos + 1].toInt() and 0xFF) shl 16) or
                ((upstreamResp[ttlPos + 2].toInt() and 0xFF) shl 8) or
                (upstreamResp[ttlPos + 3].toInt() and 0xFF)
            assertTrue("Upstream TTL for $host not clamped <= 10s: got $clampedTtl", clampedTtl <= 10)

            // Verify EDNS0 OPT DO-bit (0x80) was NOT corrupted by TTL clamping
            val optFlagsPos = qLen + 16 + 5
            assertEquals(0x80.toByte(), upstreamResp[optFlagsPos + 2])
            totalVerifiedQueries++
        }

        assertTrue("Expected > 100 verified DNS queries, ran $totalVerifiedQueries", totalVerifiedQueries >= 116)
    }

    // =========================================================================
    // 5. NsfwVisionGuard + PixelHeuristicNsfwClassifier Adversarial Matrix
    // =========================================================================

    @Test
    fun nsfwVisionGuardAndPixelHeuristicHandleAdversarialImagesAllowlistAndTiersDeterministically() {
        val skin = rgb(224, 168, 132)
        val navy = rgb(24, 34, 54)
        val white = rgb(248, 248, 248)
        val black = rgb(16, 16, 16)

        val explicitSkinPng = encodeSyntheticPng(256, 256) { x, y ->
            if (x in 16..240 && y in 16..240) skin else navy
        }
        val safeDocumentPng = encodeSyntheticPng(256, 256) { x, y ->
            if (y % 14 in 3..6 && x in 20..236 && (x / 5) % 2 == 0) black else white
        }
        val garbageBytes = ByteArray(8_192) { (it * 31).toByte() }

        NsfwVisionEngine(classifier = PixelHeuristicNsfwClassifier).use { engine ->
            // Explicit skin blocked on kosher & family
            val kosherHit = engine.inspectImage("untrusted.example", "image/png", explicitSkinPng, NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER)
            val familyHit = engine.inspectImage("untrusted.example", "image/png", explicitSkinPng, NsfwVisionGuard.ProtectionTier.FAMILY)
            assertTrue("Explicit skin image must be blocked on STRICT_OR_KOSHER", kosherHit.blocked)
            assertTrue("Explicit skin image must be blocked on FAMILY", familyHit.blocked)

            // Allowlisted Israeli site (dirshu.co.il / gov.il) skips inspection cleanly
            val allowlisted = engine.inspectImage(
                host = "cdn.dirshu.co.il",
                contentType = "image/png",
                imageBytes = explicitSkinPng,
                tier = NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER,
                allowlistedHosts = BlocklistSyncManager.SAFETY_MUST_ALLOW,
            )
            assertFalse(allowlisted.blocked)
            assertEquals("skipped_policy", allowlisted.reason)

            // Safe text page NEVER falsely blocked
            val safeDoc = engine.inspectImage("docs.example", "image/png", safeDocumentPng, NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER)
            assertFalse(safeDoc.blocked)
            assertEquals("safe", safeDoc.reason)

            // Garbage/corrupt image payload fails open with zero crash
            val corrupt = engine.inspectImage("cdn.example", "image/jpeg", garbageBytes, NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER)
            assertFalse(corrupt.blocked)
            assertEquals("classifier_unavailable", corrupt.reason)
        }
    }

    // =========================================================================
    // 6. ProminentDisclosurePolicy Zero-Bypass Consent Gate Matrix
    // =========================================================================

    @Test
    fun prominentDisclosurePolicyEnforcesIndependentExplicitConsentAndPlayStoreGuarantees() {
        val storeMap = mutableMapOf<String, Boolean>()
        val store = object : ProminentDisclosurePolicy.ConsentStore {
            override fun isAccepted(key: String): Boolean = storeMap[key] == true
            override fun markAccepted(key: String) {
                storeMap[key] = true
            }
        }
        val gate = ProminentDisclosurePolicy.ConsentGate(store)

        // Repeated declines MUST NEVER leak into proceed()
        var proceeded = 0
        repeat(5) {
            var declineFn: (() -> Unit)? = null
            val action = gate.request(
                permission = ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE,
                onShowDisclosure = { spec, _, onDecline ->
                    assertTrue(spec.guaranteesZeroCloudLogs)
                    assertTrue(spec.guaranteesNoAdMonetization)
                    assertTrue(ProminentDisclosurePolicy.formatMessage(spec, isHebrew = true).contains("VpnService"))
                    declineFn = onDecline
                },
                onProceed = { proceeded++ },
            )
            assertEquals(ProminentDisclosurePolicy.GateAction.SHOW_DISCLOSURE, action)
            declineFn!!.invoke()
        }
        assertEquals(0, proceeded)
        assertFalse(store.isAccepted(ProminentDisclosurePolicy.KEY_VPN_ACCEPTED))

        // Accepting VPN still MUST NOT unlock AccessibilityService
        var acceptVpn: (() -> Unit)? = null
        gate.request(
            permission = ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE,
            onShowDisclosure = { _, onAccept, _ -> acceptVpn = onAccept },
            onProceed = { proceeded++ },
        )
        acceptVpn!!.invoke()
        assertEquals(1, proceeded)

        var accShown = 0
        val accAction = gate.request(
            permission = ProminentDisclosurePolicy.SensitivePermission.ACCESSIBILITY_SERVICE,
            onShowDisclosure = { spec, _, _ ->
                accShown++
                assertTrue(spec.guaranteesZeroCloudLogs)
                assertTrue(spec.guaranteesNoAdMonetization)
            },
            onProceed = { proceeded++ },
        )
        assertEquals(ProminentDisclosurePolicy.GateAction.SHOW_DISCLOSURE, accAction)
        assertEquals(1, accShown)
        assertEquals(1, proceeded)
        assertNull(storeMap[ProminentDisclosurePolicy.KEY_ACCESSIBILITY_ACCEPTED])
        assertNotNull(storeMap[ProminentDisclosurePolicy.KEY_VPN_ACCEPTED])
    }
}
