package org.shomer.android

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
import java.util.concurrent.atomic.AtomicInteger
import java.util.zip.GZIPOutputStream

class BlocklistSyncManagerTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun gzip(text: String): ByteArray {
        val baos = ByteArrayOutputStream()
        GZIPOutputStream(baos).use { it.write(text.toByteArray(StandardCharsets.UTF_8)) }
        return baos.toByteArray()
    }

    private fun buildManifestJson(
        generatedAt: String = "2026-12-20T03:00:00.000Z",
        packs: List<Triple<String, String, ByteArray>>,
    ): String {
        val total = packs.size * 100
        val packItems = packs.joinToString(",") { (category, fileName, gzBytes) ->
            val sha = BlocklistSyncManager.sha256Hex(gzBytes)
            """
            {
              "category": "$category",
              "fileName": "$fileName",
              "domainCount": 100,
              "gzipBytes": ${gzBytes.size},
              "sha256": "$sha",
              "sourceName": "Test $category",
              "sourceUrl": "https://example.com/$fileName"
            }
            """.trimIndent()
        }
        return """
        {
          "schemaVersion": 1,
          "generatedAt": "$generatedAt",
          "totalDomains": $total,
          "packs": [$packItems]
        }
        """.trimIndent()
    }

    @Test
    fun fetchesManifestAndGzipPacksVerifiesSha256AndAtomicallyLoadsDomains() {
        val nsfwGz = gzip("# HaGeZi NSFW\npornhub.com\n*.xvideos.com\nBAD-ADULT.ORG.\n")
        val adsGz = gzip("pagead2.googlesyndication.com\ndoubleclick.net\n")
        val manifest = buildManifestJson(
            packs = listOf(
                Triple("nsfw", "nsfw.txt.gz", nsfwGz),
                Triple("ads_oisd", "ads_oisd.txt.gz", adsGz),
            ),
        )

        val base = "https://example.test/blocklists-latest"
        val responses = mapOf(
            "$base/manifest.json" to manifest.toByteArray(StandardCharsets.UTF_8),
            "$base/nsfw.txt.gz" to nsfwGz,
            "$base/ads_oisd.txt.gz" to adsGz,
        )

        val manager = BlocklistSyncManager(
            cacheDir = tempFolder.newFolder("cache1"),
            releaseBaseUrl = base,
            fetcher = BlocklistSyncManager.PackFetcher { url -> responses[url] },
        )

        val result = manager.syncNow(nowMs = 100_000L)
        assertTrue(result.success)
        assertEquals(2, result.loadedPacks)
        assertEquals(0, result.cacheHits)
        assertEquals(5, result.loadedDomains)
        assertEquals(5, manager.domainCount())
        assertEquals("2026-12-20T03:00:00.000Z", result.manifestGeneratedAt)

        // Exact & subdomain suffix matching
        assertTrue(manager.shouldBlockDomain("pornhub.com"))
        assertTrue(manager.shouldBlockDomain("www.pornhub.com"))
        assertTrue(manager.shouldBlockDomain("cdn.xvideos.com"))
        assertTrue(manager.shouldBlockDomain("bad-adult.org"))
        assertTrue(manager.shouldBlockDomain("pagead2.googlesyndication.com"))
        assertFalse(manager.shouldBlockDomain("dirshu.co.il"))
        assertFalse(manager.shouldBlockDomain("shomer-plus.onrender.com"))

        // Explicit user allowlist overrides blocklist pack
        assertFalse(
            manager.shouldBlockDomain(
                rawDomain = "bad-adult.org",
                normalizedAllowed = setOf("bad-adult.org"),
            ),
        )
    }

    @Test
    fun rejectsTamperedPackOnSha256MismatchAndPreservesPreviousAtomicSnapshot() {
        val goodGz = gzip("evil-initial.com\n")
        val manifestV1 = buildManifestJson(
            generatedAt = "2026-12-19T03:00:00.000Z",
            packs = listOf(Triple("nsfw", "nsfw.txt.gz", goodGz)),
        )

        val tamperedGz = gzip("tampered-domain.com\n")
        val differentExpectedGz = gzip("expected-domain.com\n")
        val manifestV2 = buildManifestJson(
            generatedAt = "2026-12-20T03:00:00.000Z",
            packs = listOf(Triple("nsfw", "nsfw.txt.gz", differentExpectedGz)),
        )

        val base = "https://example.test/blocklists-latest"
        var currentResponses = mapOf(
            "$base/manifest.json" to manifestV1.toByteArray(StandardCharsets.UTF_8),
            "$base/nsfw.txt.gz" to goodGz,
        )

        val manager = BlocklistSyncManager(
            cacheDir = tempFolder.newFolder("cache2"),
            releaseBaseUrl = base,
            fetcher = BlocklistSyncManager.PackFetcher { url -> currentResponses[url] },
        )

        assertTrue(manager.syncNow(nowMs = 1_000L).success)
        assertTrue(manager.shouldBlockDomain("evil-initial.com"))

        // Now serve manifestV2 whose SHA-256 does not match tamperedGz
        currentResponses = mapOf(
            "$base/manifest.json" to manifestV2.toByteArray(StandardCharsets.UTF_8),
            "$base/nsfw.txt.gz" to tamperedGz,
        )
        val failResult = manager.syncNow(nowMs = 99_000_000L)
        assertFalse(failResult.success)
        assertEquals("sha256_mismatch:nsfw.txt.gz", failResult.error)

        // Previous atomic domain set MUST remain intact
        assertTrue(manager.shouldBlockDomain("evil-initial.com"))
        assertFalse(manager.shouldBlockDomain("tampered-domain.com"))
    }

    @Test
    fun reusesVerifiedDiskCacheAndSupportsOfflineBootLoad() {
        val nsfwGz = gzip("blocked-site.example\n")
        val manifest = buildManifestJson(
            packs = listOf(Triple("nsfw", "nsfw.txt.gz", nsfwGz)),
        )
        val base = "https://example.test/blocklists-latest"
        val packFetchCount = AtomicInteger(0)
        val cacheDir = tempFolder.newFolder("cache3")

        val manager1 = BlocklistSyncManager(
            cacheDir = cacheDir,
            releaseBaseUrl = base,
            fetcher = BlocklistSyncManager.PackFetcher { url ->
                when (url) {
                    "$base/manifest.json" -> manifest.toByteArray(StandardCharsets.UTF_8)
                    "$base/nsfw.txt.gz" -> {
                        packFetchCount.incrementAndGet()
                        nsfwGz
                    }
                    else -> null
                }
            },
        )

        val first = manager1.syncNow(nowMs = 10_000L)
        assertTrue(first.success)
        assertEquals(1, packFetchCount.get())
        assertEquals(0, first.cacheHits)

        // Second sync with identical SHA-256 must skip pack download (cache hit)
        val second = manager1.syncNow(nowMs = 20_000L)
        assertTrue(second.success)
        assertEquals(1, packFetchCount.get())
        assertEquals(1, second.cacheHits)

        // Cold restart offline: loadFromDiskCache restores verified snapshot with zero network calls
        val offlineManager = BlocklistSyncManager(
            cacheDir = cacheDir,
            releaseBaseUrl = base,
            fetcher = BlocklistSyncManager.PackFetcher { null },
        )
        val loaded = offlineManager.loadFromDiskCache()
        assertEquals(1, loaded)
        assertTrue(offlineManager.shouldBlockDomain("sub.blocked-site.example"))
    }

    @Test
    fun neverBlocksCriticalSafetyAllowlistEvenIfPoisonedPackIncludesThem() {
        val poisonedGz = gzip(
            "dirshu.co.il\ngov.il\ngoogle.com\ngoogle.co.il\nwhatsapp.net\nshomer-plus.onrender.com\nactual-bad.com\n",
        )
        val domains = BlocklistSyncManager.decompressGzipDomains(poisonedGz)
        assertEquals(setOf("actual-bad.com"), domains)
    }

    @Test
    fun rejectsMalformedManifestAndPathTraversalFileNames() {
        assertNull(BlocklistSyncManager.parseManifestJson("not json"))
        assertNull(BlocklistSyncManager.parseManifestJson("""{"schemaVersion":2,"generatedAt":"2026-01-01","totalDomains":0,"packs":[]}"""))
        val traversal = """
            {
              "schemaVersion": 1,
              "generatedAt": "2026-12-20T03:00:00Z",
              "totalDomains": 1,
              "packs": [{
                "category": "nsfw",
                "fileName": "../evil.txt.gz",
                "domainCount": 1,
                "gzipBytes": 10,
                "sha256": "${"a".repeat(64)}",
                "sourceName": "Bad",
                "sourceUrl": "https://example.com"
              }]
            }
        """.trimIndent()
        assertNull(BlocklistSyncManager.parseManifestJson(traversal))
    }

    @Test
    fun offlineLookupScalesUnderPointOneMillisecondPerQueryOnFiftyThousandDomains() {
        val sb = StringBuilder()
        for (i in 0 until 50_000) {
            sb.append("blocked-domain-").append(i).append(".example.org\n")
        }
        val gz = gzip(sb.toString())
        val manifest = buildManifestJson(packs = listOf(Triple("nsfw", "nsfw.txt.gz", gz)))
        val base = "https://example.test/blocklists-latest"
        val manager = BlocklistSyncManager(
            cacheDir = tempFolder.newFolder("cache_perf"),
            releaseBaseUrl = base,
            fetcher = BlocklistSyncManager.PackFetcher { url ->
                when (url) {
                    "$base/manifest.json" -> manifest.toByteArray(StandardCharsets.UTF_8)
                    "$base/nsfw.txt.gz" -> gz
                    else -> null
                }
            },
        )

        val sync = manager.syncNow()
        assertTrue(sync.success)
        assertEquals(50_000, sync.loadedDomains)

        // Warmup
        for (i in 0 until 200) {
            manager.shouldBlockDomain("sub.blocked-domain-$i.example.org")
        }

        val queries = 2_000
        val startNs = System.nanoTime()
        var blockedHits = 0
        for (i in 0 until queries) {
            if (manager.shouldBlockDomain("a.b.blocked-domain-${i * 10}.example.org")) {
                blockedHits++
            }
        }
        val elapsedNs = System.nanoTime() - startNs
        val avgMs = (elapsedNs.toDouble() / queries) / 1_000_000.0
        assertEquals(queries, blockedHits)
        assertTrue("Expected < 0.1ms avg lookup, got ${avgMs}ms", avgMs < 0.1)
    }

    @Test
    fun syncCadenceAndCategorySelectionMatchPolicyLevels() {
        val manager = BlocklistSyncManager(
            cacheDir = tempFolder.newFolder("cache_cadence"),
            fetcher = BlocklistSyncManager.PackFetcher { null },
        )
        assertTrue(manager.shouldSync(nowMs = 1_000L))

        val familyCats = BlocklistSyncManager.categoriesForPolicyLevel("family", blockAds = true)
        assertTrue("nsfw" in familyCats)
        assertTrue("ads_oisd" in familyCats)

        val customNoAds = BlocklistSyncManager.categoriesForPolicyLevel("custom", blockAds = false)
        assertFalse("nsfw" in customNoAds)
        assertFalse("ads_oisd" in customNoAds)
        assertTrue("malware_tif" in customNoAds)
        assertTrue("bypass_doh_vpn" in customNoAds)
        assertNotNull(BlocklistSyncManager.DEFAULT_RELEASE_BASE_URL)
    }
}
