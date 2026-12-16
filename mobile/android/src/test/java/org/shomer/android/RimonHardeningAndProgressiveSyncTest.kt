package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * JVM TDD verification for ADR-0029:
 * - 15-minute progressive background sync & update check cadence
 * - YouTube Shorts pre-fetch & DOM blocking
 * - Precision per-flag Google tab stripping
 * - Kosher/Strict native app-blocking resilience even with partial server lists
 */
class RimonHardeningAndProgressiveSyncTest {

    @Test
    fun `progressive sync policy enforces 15-minute WorkManager and update check cadence`() {
        assertEquals(15L, ProgressiveSyncPolicy.PERIODIC_SYNC_INTERVAL_MINUTES)
        assertEquals(15L * 60L * 1000L, ProgressiveSyncPolicy.UPDATE_CHECK_INTERVAL_MS)

        // First run always triggers
        assertTrue(ProgressiveSyncPolicy.shouldRunUpdateCheck(0L, 1_000_000L))
        // 14 minutes later -> wait
        assertFalse(ProgressiveSyncPolicy.shouldRunUpdateCheck(1_000_000L, 1_000_000L + 14L * 60L * 1000L))
        // Exactly 15 minutes later -> run!
        assertTrue(ProgressiveSyncPolicy.shouldRunUpdateCheck(1_000_000L, 1_000_000L + 15L * 60L * 1000L))
        // Clock rollback -> safe to run
        assertTrue(ProgressiveSyncPolicy.shouldRunUpdateCheck(2_000_000L, 1_000_000L))
    }

    @Test
    fun `policy delta detector catches both version bump and signature change`() {
        assertFalse(ProgressiveSyncPolicy.hasPolicyChanged(3, 3, "sigA", "sigA"))
        assertTrue(ProgressiveSyncPolicy.hasPolicyChanged(3, 4, "sigA", "sigA"))
        assertTrue(ProgressiveSyncPolicy.hasPolicyChanged(3, 3, "sigA", "sigB"))
    }

    @Test
    fun `YouTube Shorts URLs and reel shelves are blocked when blockVideos is enabled`() {
        val cfg = HtmlDomSanitizer.Config(
            blockVideos = true,
            blockImages = false,
            blockNews = false,
            blockAiMode = false,
            blockShopping = false,
            blockAds = false,
        )
        assertEquals(
            "youtube_shorts_blocked",
            HtmlDomSanitizer.getBlockReasonForUrl("https://m.youtube.com/shorts/abc123", cfg, isMainFrame = true),
        )
        assertNull(
            HtmlDomSanitizer.getBlockReasonForUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ", cfg, isMainFrame = true),
        )

        val sanitized = HtmlDomSanitizer.sanitizeHtml("<html><head></head><body><ytm-reel-shelf-renderer></ytm-reel-shelf-renderer></body></html>", cfg)
        assertTrue(sanitized.contains("ytm-reel-shelf-renderer"))
        assertTrue(sanitized.contains("a[href*='/shorts/']"))
    }

    @Test
    fun `Google tab stripping is precision per-flag and does not strip Images when only blockAds is true`() {
        val adsOnly = HtmlDomSanitizer.Config(
            blockImages = false,
            blockVideos = false,
            blockNews = false,
            blockAiMode = false,
            blockShopping = false,
            blockAds = true,
        )
        val html = "<html><head></head><body><a href=\"/search?q=flowers&udm=2\">Images</a><a href=\"/search?q=flowers&udm=50\">AI Mode</a></body></html>"
        val outAdsOnly = HtmlDomSanitizer.sanitizeHtml(html, adsOnly)
        assertTrue("Images tab should remain when only blockAds=true", outAdsOnly.contains("udm=2"))
        assertTrue("AI Mode tab should remain when only blockAds=true", outAdsOnly.contains("udm=50"))

        val imagesOnly = adsOnly.copy(blockImages = true)
        val outImagesOnly = HtmlDomSanitizer.sanitizeHtml(html, imagesOnly)
        assertFalse("Images tab link must be stripped when blockImages=true", outImagesOnly.contains(">Images</a>"))
        assertTrue("AI Mode tab link should remain when blockAiMode=false", outImagesOnly.contains(">AI Mode</a>"))
    }

    @Test
    fun `kosher and strict levels keep YouTube, TikTok, Play Store, and Google App locked even with partial server packages`() {
        val pkgs = AppGuardMatcher.defaultOfflineBlockedPackages(
            policyLevel = "kosher",
            hideAppStore = true,
            hasSyncedServerPackages = true,
        )
        assertTrue(pkgs.contains("com.google.android.youtube"))
        assertTrue(pkgs.contains("com.android.vending"))
        assertTrue(pkgs.contains("com.zhiliaoapp.musically"))
        assertTrue(pkgs.contains("com.google.android.googlequicksearchbox"))
        assertNotNull(pkgs)
    }
}
