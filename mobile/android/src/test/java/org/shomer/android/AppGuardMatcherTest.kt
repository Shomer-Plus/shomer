package org.shomer.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AppGuardMatcherTest {

    @Test
    fun blocksConfiguredAppsButNeverBlocksCriticalSystemOrShomerPackages() {
        val blocked = setOf(
            "com.google.android.youtube",
            "com.android.chrome",
            "org.shomer.protection",
            "com.android.settings",
        )
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.google.android.youtube", blocked))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.android.chrome", blocked))
        // Anti-lockout guarantee
        assertFalse(AppGuardMatcher.shouldBlockAppPackage("org.shomer.protection", blocked))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage("com.android.settings", blocked))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage("com.whatsapp", blocked))
    }

    @Test
    fun detectsBlockedGoogleSearchTabUrls() {
        assertTrue(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                "https://www.google.com/search?q=test&udm=2",
                blockImages = true,
                blockVideos = false,
                blockNews = false,
                blockAiMode = false,
            ),
        )
        assertTrue(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                "https://www.google.co.il/search?q=music&tbm=vid",
                blockImages = false,
                blockVideos = true,
                blockNews = false,
                blockAiMode = false,
            ),
        )
        assertTrue(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                "https://www.google.com/search?q=ai&udm=50",
                blockImages = false,
                blockVideos = false,
                blockNews = false,
                blockAiMode = true,
            ),
        )
        assertFalse(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                "https://www.google.com/search?q=weather",
                blockImages = true,
                blockVideos = true,
                blockNews = true,
                blockAiMode = true,
            ),
        )
    }

    @Test
    fun detectsHebrewAndEnglishBlockedGoogleTabLabels() {
        assertTrue(
            AppGuardMatcher.isBlockedGoogleTabLabel(
                "תמונות",
                blockImages = true,
                blockVideos = false,
                blockNews = false,
                blockAiMode = false,
            ),
        )
        assertTrue(
            AppGuardMatcher.isBlockedGoogleTabLabel(
                "סרטונים קצרים",
                blockImages = false,
                blockVideos = true,
                blockNews = false,
                blockAiMode = false,
            ),
        )
        assertTrue(
            AppGuardMatcher.isBlockedGoogleTabLabel(
                "AI Mode",
                blockImages = false,
                blockVideos = false,
                blockNews = false,
                blockAiMode = true,
            ),
        )
        assertTrue(
            AppGuardMatcher.isBlockedGoogleTabLabel(
                "חדשות",
                blockImages = false,
                blockVideos = false,
                blockNews = true,
                blockAiMode = false,
            ),
        )
        assertFalse(
            AppGuardMatcher.isBlockedGoogleTabLabel(
                "הכול",
                blockImages = true,
                blockVideos = true,
                blockNews = true,
                blockAiMode = true,
                blockShopping = true,
            ),
        )
    }

    @Test
    fun detectsShoppingTabsAdClickRedirectsAndSponsoredBadgesWithoutFalsePositives() {
        assertTrue(
            AppGuardMatcher.isBlockedGoogleSearchUrl(
                "https://www.google.co.il/search?q=shoes&udm=28",
                blockImages = false,
                blockVideos = false,
                blockNews = false,
                blockAiMode = false,
                blockShopping = true,
            ),
        )
        assertTrue(
            AppGuardMatcher.isBlockedGoogleTabLabel(
                "קניות, נבחר",
                blockImages = false,
                blockVideos = false,
                blockNews = false,
                blockAiMode = false,
                blockShopping = true,
            ),
        )
        assertTrue(AppGuardMatcher.isBlockedAdRedirectUrl("https://www.googleadservices.com/pagead/aclk?sa=L"))
        assertTrue(AppGuardMatcher.isBlockedAdRedirectUrl("https://www.google.co.il/aclk?sa=l&ai=123"))
        assertTrue(AppGuardMatcher.isBlockedAdRedirectUrl("https://adclick.g.doubleclick.net/pcs/click"))
        assertFalse(AppGuardMatcher.isBlockedAdRedirectUrl("https://www.google.com/search?q=googleadservices"))
        assertFalse(AppGuardMatcher.isBlockedAdRedirectUrl("googleadservices.com is an ad network"))

        assertTrue(AppGuardMatcher.isSponsoredBadgeLabel("ממומן"))
        assertTrue(AppGuardMatcher.isSponsoredBadgeLabel("Sponsored"))
        assertTrue(AppGuardMatcher.isSponsoredBadgeLabel("מוצרים ממומנים"))
        assertFalse(AppGuardMatcher.isSponsoredBadgeLabel("How sponsored ads work"))
    }
}
