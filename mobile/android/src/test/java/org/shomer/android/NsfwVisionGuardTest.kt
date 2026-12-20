package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.zip.CRC32
import java.util.zip.Deflater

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

    private fun encodeSyntheticPng(width: Int, height: Int, pixelAt: (x: Int, y: Int) -> Int): ByteArray {
        val scanlines = ByteArray(height * (1 + width * 3))
        var pos = 0
        for (y in 0 until height) {
            scanlines[pos++] = 0 // Filter type 0 (None)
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
        ihdr[8] = 8 // bit depth
        ihdr[9] = 2 // color type: Truecolor RGB
        writePngChunk(out, "IHDR", ihdr)
        writePngChunk(out, "IDAT", idatOut.toByteArray())
        // Standard PNG tEXt metadata chunk so synthetic solid-color test images meet MIN_INSPECT_BYTES (4KB)
        if (out.size() + 12 < NsfwVisionGuard.MIN_INSPECT_BYTES) {
            val padLen = NsfwVisionGuard.MIN_INSPECT_BYTES - out.size() + 64
            val textData = ("Comment\u0000" + "x".repeat(padLen)).toByteArray(Charsets.ISO_8859_1)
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

    @Test
    fun activePixelClassifierClassifiesHighSkinVsSafeTextLandscapeAndPortraitWithoutUnavailableFallback() {
        val skinColor = rgb(224, 168, 132)
        val darkCloth = rgb(28, 36, 52)
        val skyBlue = rgb(70, 145, 225)
        val grassGreen = rgb(62, 150, 74)
        val whitePaper = rgb(250, 250, 250)
        val blackInk = rgb(18, 18, 18)

        // 1. Very high contiguous skin (~78% skin covering center & torso)
        val highSkinPng = encodeSyntheticPng(256, 256) { x, y ->
            if (x in 24..232 && y in 24..232) skinColor else darkCloth
        }
        assertTrue(highSkinPng.size >= NsfwVisionGuard.MIN_INSPECT_BYTES)

        // 2. Safe text document (white background + dark text lines)
        val textPagePng = encodeSyntheticPng(256, 256) { x, y ->
            if (y % 16 in 4..7 && x in 20..236 && (x / 6) % 2 == 0) blackInk else whitePaper
        }

        // 3. Safe landscape (blue sky top half, green grass bottom half)
        val landscapePng = encodeSyntheticPng(256, 256) { _, y ->
            if (y < 128) skyBlue else grassGreen
        }

        // 4. Safe portrait (face ~18% skin in upper-center, dark jacket/background elsewhere)
        val portraitPng = encodeSyntheticPng(256, 256) { x, y ->
            if (x in 84..172 && y in 28..148) skinColor else darkCloth
        }

        // Default NsfwVisionEngine() uses active PixelHeuristicNsfwClassifier (NOT UnavailableClassifier)
        NsfwVisionEngine().use { engine ->
            val highSkinStrict = engine.inspectImage(
                host = "media.example.com",
                contentType = "image/png",
                imageBytes = highSkinPng,
                tier = NsfwVisionGuard.tierForPolicyLevel("kosher"),
            )
            assertTrue("High-skin image must be blocked on kosher tier", highSkinStrict.blocked)
            assertNotEquals("classifier_unavailable", highSkinStrict.reason)
            assertEquals("strict_nsfw_threshold", highSkinStrict.reason)

            val textOutcome = engine.inspectImage(
                host = "docs.example.com",
                contentType = "image/png",
                imageBytes = textPagePng,
                tier = NsfwVisionGuard.tierForPolicyLevel("kosher"),
            )
            assertFalse("Safe text document must NOT be blocked", textOutcome.blocked)
            assertEquals("safe", textOutcome.reason)

            val landscapeOutcome = engine.inspectImage(
                host = "photos.example.com",
                contentType = "image/png",
                imageBytes = landscapePng,
                tier = NsfwVisionGuard.tierForPolicyLevel("kosher"),
            )
            assertFalse("Safe landscape must NOT be blocked", landscapeOutcome.blocked)
            assertEquals("safe", landscapeOutcome.reason)

            val portraitOutcome = engine.inspectImage(
                host = "avatars.example.com",
                contentType = "image/png",
                imageBytes = portraitPng,
                tier = NsfwVisionGuard.tierForPolicyLevel("kosher"),
            )
            assertFalse("Safe head-and-shoulders portrait must NOT be blocked", portraitOutcome.blocked)
            assertEquals("safe", portraitOutcome.reason)
        }
    }

    @Test
    fun activePixelClassifierRespectsTierThresholdSensitivityAcrossKosherStrictFamilyBasicAndOff() {
        val skinColor = rgb(224, 168, 132)
        val darkBg = rgb(30, 38, 50)

        // Moderate-high contiguous skin (~53% overall, ~85% center): blocks kosher/strict, allows family/basic
        val moderateSkinPng = encodeSyntheticPng(256, 256) { x, y ->
            if (x in 34..221 && y in 34..221) skinColor else darkBg
        }

        // Very high contiguous skin (~80% overall, 100% center): blocks kosher/strict AND family/basic
        val extremeSkinPng = encodeSyntheticPng(256, 256) { x, y ->
            if (x in 14..241 && y in 14..241) skinColor else darkBg
        }

        NsfwVisionEngine().use { engine ->
            val modKosher = engine.inspectImage("img.example.com", "image/png", moderateSkinPng, NsfwVisionGuard.tierForPolicyLevel("kosher"))
            val modStrict = engine.inspectImage("img.example.com", "image/png", moderateSkinPng, NsfwVisionGuard.tierForPolicyLevel("strict"))
            val modFamily = engine.inspectImage("img.example.com", "image/png", moderateSkinPng, NsfwVisionGuard.tierForPolicyLevel("family"))
            val modBasic = engine.inspectImage("img.example.com", "image/png", moderateSkinPng, NsfwVisionGuard.tierForPolicyLevel("basic"))

            assertTrue("kosher must block moderate-high contiguous skin", modKosher.blocked)
            assertTrue("strict must block moderate-high contiguous skin", modStrict.blocked)
            assertFalse("family must allow borderline moderate skin", modFamily.blocked)
            assertEquals("safe", modFamily.reason)
            assertFalse("basic must allow borderline moderate skin", modBasic.blocked)

            val extFamily = engine.inspectImage("img.example.com", "image/png", extremeSkinPng, NsfwVisionGuard.tierForPolicyLevel("family"))
            val extOff = engine.inspectImage("img.example.com", "image/png", extremeSkinPng, NsfwVisionGuard.tierForPolicyLevel("custom"))

            assertTrue("family must block extreme contiguous skin", extFamily.blocked)
            assertEquals("family_nsfw_threshold", extFamily.reason)
            assertFalse("off/custom tier must not block", extOff.blocked)
            assertEquals("disabled", extOff.reason)
        }
    }

    @Test
    fun activePixelClassifierMeetsLatencyBudgetUnder35MsAndLruCacheHitUnder1Ms() {
        val skinColor = rgb(224, 168, 132)
        val darkBg = rgb(30, 38, 50)
        val samples = (0 until 10).map { idx ->
            encodeSyntheticPng(320, 240) { x, y ->
                if (x in (20 + idx)..(300 - idx) && y in 20..220) skinColor else darkBg
            }
        }

        NsfwVisionEngine().use { engine ->
            // Warmup JIT & ImageIO classloading
            repeat(2) { i ->
                engine.inspectImage("warm.example.com", "image/png", samples[i], NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER)
            }

            // Fresh cold-cache inference latency across 8 unique 320x240 PNGs
            val startNs = System.nanoTime()
            for (i in 2 until samples.size) {
                val out = engine.inspectImage("bench.example.com", "image/png", samples[i], NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER)
                assertNotEquals("classifier_unavailable", out.reason)
                assertFalse(out.fromCache)
            }
            val avgInferenceMs = (System.nanoTime() - startNs) / 1_000_000.0 / (samples.size - 2)
            assertTrue("Expected avg inference < 35ms, observed ${"%.2f".format(avgInferenceMs)}ms", avgInferenceMs < 35.0)

            // LRU SHA-256 cache hit latency across 100 lookups
            val cacheStartNs = System.nanoTime()
            repeat(100) {
                val hit = engine.inspectImage("bench.example.com", "image/png", samples[2], NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER)
                assertTrue(hit.fromCache)
            }
            val avgCacheHitMs = (System.nanoTime() - cacheStartNs) / 1_000_000.0 / 100.0
            println("[NSFW-BENCH] avgInferenceMs=${"%.2f".format(avgInferenceMs)}ms avgCacheHitMs=${"%.4f".format(avgCacheHitMs)}ms")
            assertTrue("Expected avg cache hit < 1ms, observed ${"%.3f".format(avgCacheHitMs)}ms", avgCacheHitMs < 1.0)
        }
    }

    @Test
    fun corruptAndTruncatedImagesFailOpenGracefullyWithoutCrashing() {
        val truncatedPng = makeFakePng(320, 240, totalBytes = 6_000) // valid IHDR header, invalid zlib payload
        val corruptJpeg = ByteArray(6_000) { 0xAB.toByte() }.also {
            it[0] = 0xFF.toByte(); it[1] = 0xD8.toByte()
        }

        NsfwVisionEngine().use { engine ->
            val r1 = engine.inspectImage("cdn.example.com", "image/png", truncatedPng, NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER)
            assertFalse("Truncated PNG must fail open", r1.blocked)
            assertEquals("classifier_unavailable", r1.reason)

            val r2 = engine.inspectImage("cdn.example.com", "image/jpeg", corruptJpeg, NsfwVisionGuard.ProtectionTier.STRICT_OR_KOSHER)
            assertFalse("Corrupt JPEG must fail open", r2.blocked)
            assertEquals("classifier_unavailable", r2.reason)
        }
    }

    @Test
    fun tfliteHelpersComputePowerOfTwoDownsamplingAndSoftmaxProbabilities() {
        assertEquals(1, OptionalTfliteNsfwClassifier.calculateInSampleSize(224, 224, 224))
        assertEquals(2, OptionalTfliteNsfwClassifier.calculateInSampleSize(600, 600, 224))
        assertEquals(4, OptionalTfliteNsfwClassifier.calculateInSampleSize(1024, 1024, 224))
        assertEquals(8, OptionalTfliteNsfwClassifier.calculateInSampleSize(2048, 1920, 224))
        assertEquals(1, OptionalTfliteNsfwClassifier.calculateInSampleSize(64, 64, 224))

        val alreadyProbs = OptionalTfliteNsfwClassifier.normalizeOutputProbabilities(
            floatArrayOf(0.05f, 0.05f, 0.70f, 0.15f, 0.05f),
        )
        assertEquals(1.0f, alreadyProbs.sum(), 0.001f)
        assertEquals(0.70f, alreadyProbs[2], 0.001f)

        val fromLogits = OptionalTfliteNsfwClassifier.normalizeOutputProbabilities(
            floatArrayOf(-2.0f, -1.5f, 0.0f, 3.0f, 1.0f),
        )
        assertEquals(1.0f, fromLogits.sum(), 0.001f)
        assertTrue("Highest logit index 3 (porn) must have highest probability", fromLogits[3] > 0.80f)

        val nanSafe = OptionalTfliteNsfwClassifier.normalizeOutputProbabilities(
            floatArrayOf(Float.NaN, 0f, 1f, 0f, 0f),
        )
        assertNotNull(nanSafe)
        assertEquals(0f, nanSafe.sum(), 0.0001f)
    }
}
