package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

class NsfwVisionGuardTest {

    private fun makeFakePng(width: Int, height: Int, totalBytes: Int = 6_000): ByteArray {
        val bytes = ByteArray(totalBytes) { 0x42 }
        // PNG signature
        bytes[0] = 0x89.toByte(); bytes[1] = 0x50; bytes[2] = 0x4E; bytes[3] = 0x47
        bytes[4] = 0x0D; bytes[5] = 0x0A; bytes[6] = 0x1A; bytes[7] = 0x0A
        // IHDR width/height big-endian at 16..23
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

    @Test
    fun normalizesRgbChannelsToZeroOneRangeWithoutMeanSubtraction() {
        assertEquals(0.0f, NsfwVisionGuard.normalizeRgbChannel(0), 0.0001f)
        assertEquals(0.50196f, NsfwVisionGuard.normalizeRgbChannel(128), 0.001f)
        assertEquals(1.0f, NsfwVisionGuard.normalizeRgbChannel(255), 0.0001f)
    }

    @Test
    fun skipsAllowlistedIsraeliSitesAndTinyIcons() {
        val allowlist = setOf("dirshu.co.il", "gov.il")
        assertFalse(NsfwVisionGuard.shouldInspectImage("www.dirshu.co.il", 50_000, 600, 400, allowlist))
        assertFalse(NsfwVisionGuard.shouldInspectImage("news.example.com", 2_000, 32, 32, allowlist))
        assertTrue(NsfwVisionGuard.shouldInspectImage("news.example.com", 42_000, 400, 300, allowlist))
    }

    @Test
    fun detectsInspectableImageContentTypesAndPngDimensions() {
        assertTrue(NsfwVisionGuard.isInspectableImageContentType("image/jpeg"))
        assertTrue(NsfwVisionGuard.isInspectableImageContentType("image/png; charset=binary"))
        assertTrue(NsfwVisionGuard.isInspectableImageContentType("IMAGE/WEBP"))
        assertFalse(NsfwVisionGuard.isInspectableImageContentType("image/svg+xml"))
        assertFalse(NsfwVisionGuard.isInspectableImageContentType("image/gif"))
        assertFalse(NsfwVisionGuard.isInspectableImageContentType("text/html; charset=utf-8"))

        val png = makeFakePng(width = 320, height = 240)
        assertEquals(320 to 240, NsfwVisionGuard.extractImageDimensions(png, "image/png"))
    }

    @Test
    fun enforcesStrictKosherAndFamilyThresholdsAccurately() {
        val suggestive = NsfwVisionGuard.NsfwScores(
            drawings = 0.02f,
            hentai = 0.01f,
            neutral = 0.45f,
            porn = 0.04f,
            sexy = 0.48f,
        )
        assertTrue(
            NsfwVisionGuard.evaluateScores(suggestive, NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER).blocked,
        )
        assertFalse(
            NsfwVisionGuard.evaluateScores(suggestive, NsfwVisionGuard.ProtectionTier.FAMILY).blocked,
        )

        val explicit = NsfwVisionGuard.NsfwScores(
            drawings = 0.01f,
            hentai = 0.05f,
            neutral = 0.10f,
            porn = 0.72f,
            sexy = 0.12f,
        )
        assertTrue(
            NsfwVisionGuard.evaluateScores(explicit, NsfwVisionGuard.ProtectionTier.FAMILY).blocked,
        )
    }

    @Test
    fun lruCacheEvictsOldestEntriesAndReturnsInstantVerdicts() {
        val cache = NsfwVerdictCache(maxEntries = 2)
        cache.put("hash1", true)
        cache.put("hash2", false)
        assertEquals(true, cache.get("hash1"))
        cache.put("hash3", true) // evicts hash2 (least recently used)
        assertEquals(2, cache.size())
        assertNull(cache.get("hash2"))
        assertEquals(true, cache.get("hash1"))
        assertEquals(true, cache.get("hash3"))
    }

    @Test
    fun visionEngineFallsBackGracefullyWhenWeightsMissingOrClassifierThrows() {
        val img = makeFakePng(300, 300)

        NsfwVisionEngine(classifier = NsfwVisionGuard.UnavailableClassifier).use { engine ->
            val outcome = engine.inspectImage(
                host = "cdn.example.com",
                contentType = "image/png",
                imageBytes = img,
                tier = NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER,
            )
            assertFalse(outcome.blocked)
            assertEquals("classifier_unavailable", outcome.reason)
            assertEquals(0, engine.cacheSize())
        }

        NsfwVisionEngine(classifier = { _, _ -> throw IllegalStateException("Simulated TFLite crash") }).use { engine ->
            val outcome = engine.inspectImage(
                host = "cdn.example.com",
                contentType = "image/png",
                imageBytes = img,
                tier = NsfwVisionGuard.ProtectionTier.FAMILY,
            )
            assertFalse(outcome.blocked)
            assertEquals("classifier_unavailable", outcome.reason)
        }
    }

    @Test
    fun visionEngineCachesVerdictsPerTierAndSkipsTinyIconsAndAllowlistedReferers() {
        val calls = AtomicInteger(0)
        val borderlineScores = NsfwVisionGuard.NsfwScores(
            drawings = 0.01f,
            hentai = 0.01f,
            neutral = 0.45f,
            porn = 0.03f,
            sexy = 0.50f,
        )
        val largePng = makeFakePng(400, 300)
        val tinyIconPng = makeFakePng(32, 32, totalBytes = 6_000)

        NsfwVisionEngine(
            classifier = { _, _ ->
                calls.incrementAndGet()
                borderlineScores
            },
        ).use { engine ->
            // Tiny 32x32 icon skipped even when file size >= 4KB
            val iconOutcome = engine.inspectImage(
                host = "cdn.example.com",
                contentType = "image/png",
                imageBytes = tinyIconPng,
                tier = NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER,
            )
            assertFalse(iconOutcome.blocked)
            assertEquals("skipped_policy", iconOutcome.reason)
            assertEquals(0, calls.get())

            // Allowlisted Referer skipped
            val refOutcome = engine.inspectImage(
                host = "cdn.thirdparty.net",
                contentType = "image/png",
                imageBytes = largePng,
                tier = NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER,
                allowlistedHosts = setOf("dirshu.co.il"),
                refererHost = "www.dirshu.co.il",
            )
            assertFalse(refOutcome.blocked)
            assertEquals("allowlisted_referer", refOutcome.reason)
            assertEquals(0, calls.get())

            // STRICT_OR_KOSHER blocks borderline image and caches it
            val strict1 = engine.inspectImage(
                host = "news.example.com",
                contentType = "image/png",
                imageBytes = largePng,
                tier = NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER,
            )
            assertTrue(strict1.blocked)
            assertFalse(strict1.fromCache)
            assertEquals(1, calls.get())

            // Second call hits LRU SHA-256 cache with 0 classifier calls
            val strict2 = engine.inspectImage(
                host = "news.example.com",
                contentType = "image/png",
                imageBytes = largePng,
                tier = NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER,
            )
            assertTrue(strict2.blocked)
            assertTrue(strict2.fromCache)
            assertEquals(1, calls.get())

            // FAMILY tier evaluates independently (not poisoned by STRICT cache entry)
            val family = engine.inspectImage(
                host = "news.example.com",
                contentType = "image/png",
                imageBytes = largePng,
                tier = NsfwVisionGuard.ProtectionTier.FAMILY,
            )
            assertFalse(family.blocked)
            assertFalse(family.fromCache)
            assertEquals(2, calls.get())
        }
    }

    @Test
    fun visionEngineEnforcesBoundedConcurrencyOfTwoWorkers() {
        val active = AtomicInteger(0)
        val peakActive = AtomicInteger(0)

        NsfwVisionEngine(
            classifier = { _, _ ->
                val cur = active.incrementAndGet()
                peakActive.accumulateAndGet(cur, ::maxOf)
                Thread.sleep(40)
                active.decrementAndGet()
                NsfwVisionGuard.NsfwScores(0f, 0f, 0.99f, 0.005f, 0.005f)
            },
            maxConcurrentInferences = 2,
            maxQueuedInferences = 16,
            inferenceTimeoutMs = 2_000L,
        ).use { engine ->
            val callerPool = Executors.newFixedThreadPool(6)
            val latch = CountDownLatch(6)
            try {
                for (i in 0 until 6) {
                    val uniqueImg = makeFakePng(300, 300).also { it[100] = i.toByte() }
                    callerPool.execute {
                        try {
                            val res = engine.inspectImage(
                                host = "gallery.example.com",
                                contentType = "image/png",
                                imageBytes = uniqueImg,
                                tier = NsfwVisionGuard.ProtectionTier.FAMILY,
                            )
                            assertFalse(res.blocked)
                        } finally {
                            latch.countDown()
                        }
                    }
                }
                assertTrue(latch.await(5, TimeUnit.SECONDS))
                assertTrue("Expected bounded concurrency <= 2, observed ${peakActive.get()}", peakActive.get() <= 2)
            } finally {
                callerPool.shutdownNow()
            }
        }
    }
}
