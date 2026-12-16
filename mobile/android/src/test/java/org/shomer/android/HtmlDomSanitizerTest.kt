package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HtmlDomSanitizerTest {

    @Test
    fun stripsBase64ImagesSponsoredCardsAndGoogleTabsBeforeRender() {
        val cfg = HtmlDomSanitizer.Config(
            blockImages = true,
            blockVideos = true,
            blockAiMode = true,
            blockShopping = true,
            blockAds = true,
        )
        val raw = """
            <!DOCTYPE html><html><head><script nonce="n123">var x=1;</script></head><body>
            <div id="tads"><div><a href="/aclk?sa=L">Sponsored Store</a></div></div>
            <div class="pla-unit"><span>Shopping Carousel</span></div>
            <div data-hveid="CAIQAA"><span>ממומן</span><a href="/aclk?sa=L">Hebrew Ad</a></div>
            <div data-hveid="CAIQBB"><p>Organic article mentioning ממומן</p><a href="https://example.org">Read</a></div>
            <a href="/search?q=test&udm=2">תמונות</a>
            <a href="/search?q=test&udm=50">מצב AI</a>
            <div data-attrid="ai_overview"><div>AI Overview Answer</div></div>
            <img src="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==" />
            <iframe src="https://www.youtube.com/embed/abc"></iframe>
            <p>Safe organic search result</p></body></html>
        """.trimIndent()

        val cleaned = HtmlDomSanitizer.sanitizeHtml(raw, cfg)
        assertFalse(cleaned.contains("Sponsored Store"))
        assertFalse(cleaned.contains("Shopping Carousel"))
        assertFalse(cleaned.contains("Hebrew Ad"))
        assertFalse(cleaned.contains("AI Overview Answer"))
        assertFalse(cleaned.contains("data:image/jpeg;base64"))
        assertFalse(cleaned.contains("<img"))
        assertFalse(cleaned.contains("youtube.com/embed"))
        assertFalse(cleaned.contains("udm=2\">תמונות</a>"))
        assertFalse(cleaned.contains("udm=50\">מצב AI</a>"))
        assertTrue(cleaned.contains("Organic article mentioning ממומן"))
        assertTrue(cleaned.contains("Safe organic search result"))
        assertTrue(cleaned.contains("<head><style data-shomer-dom=\"1\" nonce=\"n123\">"))
        assertTrue(cleaned.contains("<script data-shomer-dom=\"1\" nonce=\"n123\">"))
    }

    @Test
    fun blocksAdClicksGoogleTabsAndBlockedDomainsBeforeFetch() {
        val cfg = HtmlDomSanitizer.Config(
            blockImages = true,
            blockVideos = true,
            blockShopping = true,
            blockAiMode = true,
            blockAds = true,
            blockedDomains = setOf("tiktok.com"),
        )
        assertEquals("ad_blocked", HtmlDomSanitizer.getBlockReasonForUrl("https://www.google.co.il/aclk?sa=l", cfg, true))
        assertEquals("google_tab_blocked", HtmlDomSanitizer.getBlockReasonForUrl("https://www.google.co.il/search?q=x&udm=2", cfg, true))
        assertEquals("google_tab_blocked", HtmlDomSanitizer.getBlockReasonForUrl("https://www.google.co.il/search?q=x&udm=50", cfg, true))
        assertEquals("google_tab_blocked", HtmlDomSanitizer.getBlockReasonForUrl("https://www.google.co.il/search?q=x&tbm=shop", cfg, true))
        assertEquals("domain_blocked", HtmlDomSanitizer.getBlockReasonForUrl("https://www.tiktok.com/@user", cfg, true))
        assertEquals("image_blocked", HtmlDomSanitizer.getBlockReasonForUrl("https://example.org/photo.webp", cfg, false))
        assertNull(HtmlDomSanitizer.getBlockReasonForUrl("https://www.google.co.il/search?q=jerusalem+weather", cfg, true))
        assertNull(HtmlDomSanitizer.getBlockReasonForUrl("https://shomer-plus.onrender.com/dashboard", cfg, true))
    }
}
