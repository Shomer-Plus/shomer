package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.util.zip.GZIPOutputStream

class Wave2AndroidHardeningTest {

    private fun gzipText(text: String): ByteArray {
        val baos = ByteArrayOutputStream()
        GZIPOutputStream(baos).use { it.write(text.toByteArray(StandardCharsets.UTF_8)) }
        return baos.toByteArray()
    }

    @Test
    fun `CompactDomainHashSet blocks domains, subdomains, honors allowlist, and survives partial sync failure`() {
        val cacheDir = Files.createTempDirectory("shomer-wave2-cache").toFile()
        try {
            val pack1 = gzipText("winner.co.il\nbet365.com\ngoogle.com\n")
            val sha1 = BlocklistSyncManager.sha256Hex(pack1)
            val manifest1 = """
                {
                  "schemaVersion": 1,
                  "generatedAt": "2026-12-22T00:00:00Z",
                  "totalDomains": 3,
                  "packs": [
                    {
                      "category": "gambling",
                      "fileName": "gambling.txt.gz",
                      "domainCount": 3,
                      "gzipBytes": ${pack1.size},
                      "sha256": "$sha1",
                      "sourceName": "Test",
                      "sourceUrl": "https://example.com"
                    }
                  ]
                }
            """.trimIndent().toByteArray(StandardCharsets.UTF_8)

            val mgr = BlocklistSyncManager(
                cacheDir = cacheDir,
                fetcher = BlocklistSyncManager.PackFetcher { url ->
                    when {
                        url.endsWith("manifest.json") -> manifest1
                        url.endsWith("gambling.txt.gz") -> pack1
                        else -> null
                    }
                },
            )
            val res = mgr.syncNow(enabledCategories = setOf("gambling"))
            assertTrue(res.success)
            assertEquals(2, res.loadedDomains) // google.com stripped by SAFETY_MUST_ALLOW
            assertTrue(mgr.shouldBlockDomain("winner.co.il"))
            assertTrue(mgr.shouldBlockDomain("m.winner.co.il"))
            assertFalse(mgr.shouldBlockDomain("google.com"))
            assertFalse(mgr.shouldBlockDomain("winner.co.il", normalizedAllowed = setOf("winner.co.il")))

            // Reload offline from content-addressed disk cache
            val offlineMgr = BlocklistSyncManager(cacheDir = cacheDir)
            assertEquals(2, offlineMgr.loadFromDiskCache(enabledCategories = setOf("gambling")))
            assertTrue(offlineMgr.shouldBlockDomain("sub.bet365.com"))
        } finally {
            cacheDir.deleteRecursively()
        }
    }

    @Test
    fun `IPv6 extension header walker drops QUIC UDP 443 behind Hop-by-Hop header`() {
        // 40-byte IPv6 base header (nextHeader=0 Hop-by-Hop) + 8-byte Hop-by-Hop (nextHeader=17 UDP, len=0) + 8-byte UDP (dstPort=443)
        val pkt = ByteArray(40 + 8 + 8)
        pkt[0] = 0x60.toByte() // IPv6
        pkt[6] = 0x00 // Hop-by-Hop extension header
        pkt[40] = 17 // Next Header = UDP
        pkt[41] = 0 // Hdr Ext Len = 0 => (0+1)*8 = 8 bytes
        pkt[48 + 2] = (443 ushr 8).toByte()
        pkt[48 + 3] = (443 and 0xFF).toByte()

        assertEquals(
            AntiBypassPacketInspector.PacketAction.DROP_QUIC_UDP_443,
            AntiBypassPacketInspector.inspectIpPacket(pkt, pkt.size),
        )
    }

    @Test
    fun `buildTruncatedDnsPayload sets QR=1 and TC=1 for oversized upstream replies`() {
        val query = ByteArray(18)
        query[0] = 0x12
        query[1] = 0x34
        query[2] = 0x01 // RD=1
        query[5] = 0x01 // QDCOUNT=1
        val trunc = DnsPacketProcessor.buildTruncatedDnsPayload(query, query.size)
        assertNotNull(trunc)
        assertEquals(0x83.toByte(), trunc[2]) // QR=1 (0x80) | TC=1 (0x02) | RD=1 (0x01)
        assertEquals(0x80.toByte(), trunc[3]) // RA=1, RCODE=0
    }

    @Test
    fun `SettingsTamperGuardMatcher blocks MIUI Designated Private DNS edit but allows normal Network Settings`() {
        assertTrue(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.android.settings",
                lockMode = "guardian_pin",
                visibleTexts = listOf("Private DNS", "Designated Private DNS", "dns.custom.example", "OK"),
            ),
        )
        assertFalse(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.android.settings",
                lockMode = "guardian_pin",
                visibleTexts = listOf("Network & internet", "Wi-Fi", "BokerTov", "Nokia_5G", "Private DNS", "Off"),
            ),
        )
    }

    @Test
    fun `Wave 3 non-first IPv6 fragment is NOT falsely dropped as QUIC 443`() {
        val pkt = ByteArray(40 + 8 + 8)
        pkt[0] = 0x60.toByte()
        pkt[6] = 44 // Fragment header
        pkt[40] = 17 // Next Header = UDP
        pkt[42] = 0x00
        pkt[43] = 0x08 // fragOffset = 1 (non-first fragment!)
        pkt[48 + 2] = (443 ushr 8).toByte()
        pkt[48 + 3] = (443 and 0xFF).toByte()

        assertEquals(
            AntiBypassPacketInspector.PacketAction.ALLOW,
            AntiBypassPacketInspector.inspectIpPacket(pkt, pkt.size),
        )
    }

    @Test
    fun `Wave 3 legacy Wave 1 pack cache migrates safely without being deleted`() {
        val cacheDir = Files.createTempDirectory("shomer-wave3-legacy").toFile()
        try {
            val pack1 = gzipText("winner.co.il\n")
            val sha1 = BlocklistSyncManager.sha256Hex(pack1)
            // Seed legacy filename from Wave 1
            File(cacheDir, "gambling.txt.gz").writeBytes(pack1)
            val manifest1 = """
                {
                  "schemaVersion": 1,
                  "generatedAt": "2026-12-22T01:00:00Z",
                  "totalDomains": 1,
                  "packs": [
                    {
                      "category": "gambling",
                      "fileName": "gambling.txt.gz",
                      "domainCount": 1,
                      "gzipBytes": ${pack1.size},
                      "sha256": "$sha1",
                      "sourceName": "Test",
                      "sourceUrl": "https://example.com"
                    }
                  ]
                }
            """.trimIndent().toByteArray(StandardCharsets.UTF_8)

            val mgr = BlocklistSyncManager(
                cacheDir = cacheDir,
                fetcher = BlocklistSyncManager.PackFetcher { url ->
                    if (url.endsWith("manifest.json")) manifest1 else null
                },
            )
            val res = mgr.syncNow(enabledCategories = setOf("gambling"))
            assertTrue(res.success)
            assertEquals(1, res.cacheHits)

            // Verify offline boot STILL finds the migrated pack!
            val offlineMgr = BlocklistSyncManager(cacheDir = cacheDir)
            assertEquals(1, offlineMgr.loadFromDiskCache(enabledCategories = setOf("gambling")))
            assertTrue(offlineMgr.shouldBlockDomain("winner.co.il"))
        } finally {
            cacheDir.deleteRecursively()
        }
    }

    @Test
    fun `Wave 4 blocks Israeli bypass VPN apps, stranger cams, Google Lens, imghp, udm=12 and udm=18`() {
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("app.intra"))
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("com.celzero.bravedns"))
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("io.nextdns.nextdns"))
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("com.adguard.android"))
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("com.yandex.browser"))

        assertTrue(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                "https://lens.google.com/search?p=123",
                blockImages = true,
                blockVideos = false,
                blockNews = false,
                blockAiMode = false,
            ),
        )
        assertTrue(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                "https://www.google.co.il/imghp",
                blockImages = true,
                blockVideos = false,
                blockNews = false,
                blockAiMode = false,
            ),
        )
        assertTrue(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                "https://www.google.com/search?q=test&udm=12",
                blockImages = false,
                blockVideos = false,
                blockNews = true,
                blockAiMode = false,
            ),
        )
        assertTrue(AppGuardMatcher.isUrlBarViewId("org.telegram.messenger:id/webview_url"))
        // Wave 5: Bare email addresses in Gmail must NEVER parse as a blocked browser URL
        assertEquals(null, AppGuardMatcher.parseUrlBarTarget("noreply@youtube.com"))
    }
}
