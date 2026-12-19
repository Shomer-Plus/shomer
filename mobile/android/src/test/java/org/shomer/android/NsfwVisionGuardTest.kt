package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NsfwVisionGuardTest {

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
}
