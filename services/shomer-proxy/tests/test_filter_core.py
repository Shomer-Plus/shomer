import unittest
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from filter_core import (
    ShomerProxyPolicy,
    should_block_request,
    should_block_response_content_type,
    strip_html_content,
)


class TestShomerDeepProxyFilterCore(unittest.TestCase):
    def test_blocks_google_images_videos_news_ai_mode_and_shopping_at_request_layer(self) -> None:
        policy = ShomerProxyPolicy(
            block_images=True,
            block_videos=True,
            block_news=True,
            block_ai_mode=True,
            block_ads=True,
        )
        self.assertEqual(
            should_block_request("https://www.google.com/search?q=test&udm=2", "www.google.com", policy),
            (True, "google_images_blocked"),
        )
        self.assertEqual(
            should_block_request("https://www.google.co.il/search?q=test&tbm=vid", "www.google.co.il", policy),
            (True, "google_videos_blocked"),
        )
        self.assertEqual(
            should_block_request("https://www.google.com/search?q=test&tbm=nws", "www.google.com", policy),
            (True, "google_news_blocked"),
        )
        self.assertEqual(
            should_block_request("https://www.google.com/search?q=test&udm=50", "www.google.com", policy),
            (True, "google_ai_mode_blocked"),
        )
        self.assertEqual(
            should_block_request("https://www.google.co.il/search?q=shoes&tbm=shop", "www.google.co.il", policy),
            (True, "google_shopping_ads_blocked"),
        )
        self.assertEqual(
            should_block_request("https://www.google.com/search?q=weather+jerusalem", "www.google.com", policy),
            (False, "allowed"),
        )

    def test_blocks_ad_networks_and_first_party_ad_endpoints(self) -> None:
        policy = ShomerProxyPolicy(block_ads=True)
        for url, host in [
            ("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js", "pagead2.googlesyndication.com"),
            ("https://www.googleadservices.com/pagead/aclk?sa=L", "www.googleadservices.com"),
            ("https://adservice.google.co.il/adsid/integrator.js", "adservice.google.co.il"),
            ("https://cdn.taboola.com/libtrc/impl.js", "cdn.taboola.com"),
            ("https://widgets.outbrain.com/outbrain.js", "widgets.outbrain.com"),
            ("https://www.google.co.il/aclk?sa=l&ai=123", "www.google.co.il"),
            ("https://www.bing.com/aclick?ld=abc", "www.bing.com"),
        ]:
            blocked, _ = should_block_request(url, host, policy)
            self.assertTrue(blocked, f"Expected blocked: {url}")

        # Organic search & core Bing UI assets remain allowed
        self.assertEqual(
            should_block_request("https://r.bing.com/rp/app.js", "r.bing.com", policy),
            (False, "allowed"),
        )

    def test_strips_google_ads_pla_bing_ads_and_native_scripts_with_csp_nonce(self) -> None:
        policy = ShomerProxyPolicy(block_images=True, block_videos=True, block_ai_mode=True, block_ads=True)
        html = (
            "<!DOCTYPE html><html><HEAD><script nonce='abc123'>var ok=1;</script></HEAD><body>"
            "<div id='tads'><div class='nested'><a href='/aclk'>Buy Now</a></div></div>"
            "<div class='pla-unit'><span>Shopping Ad</span></div>"
            "<div aria-label='מודעות'><span>Ad Card</span></div>"
            "<li class='b_ad'><div>Bing Sponsored</div></li>"
            "<script src='https://cdn.taboola.com/libtrc/loader.js'></script>"
            "<ins class='adsbygoogle'></ins>"
            "<img src='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==' />"
            "<iframe src='https://www.youtube.com/embed/dQw4w9WgXcQ'></iframe>"
            "<p>Safe organic text result</p></body></html>"
        )
        cleaned = strip_html_content(html, policy)
        self.assertNotIn("Buy Now", cleaned)
        self.assertNotIn("Shopping Ad", cleaned)
        self.assertNotIn("Ad Card", cleaned)
        self.assertNotIn("Bing Sponsored", cleaned)
        self.assertNotIn("cdn.taboola.com/libtrc/loader.js", cleaned)
        self.assertNotIn("<ins", cleaned)
        self.assertNotIn("data:image/jpeg;base64", cleaned)
        self.assertNotIn("youtube.com/embed", cleaned)
        self.assertIn("Safe organic text result", cleaned)
        self.assertIn('<HEAD><style data-shomer-proxy="1" nonce="abc123">', cleaned)

    def test_strips_obfuscated_sponsored_cards_without_false_positives(self) -> None:
        policy = ShomerProxyPolicy(block_ads=True)
        html = (
            "<html><head></head><body>"
            "<div data-hveid='CAIQAA'><span>ממומן</span><a href='/aclk?sa=L'>Promo Store</a></div>"
            "<div data-hveid='CAIQBB'><p>Article explaining Sponsored (ממומן) content</p><a href='https://example.org'>Read</a></div>"
            "</body></html>"
        )
        cleaned = strip_html_content(html, policy)
        self.assertNotIn("Promo Store", cleaned)
        self.assertIn("Article explaining Sponsored", cleaned)

    def test_blocks_raw_image_and_video_content_types(self) -> None:
        policy = ShomerProxyPolicy(block_images=True, block_videos=True)
        self.assertTrue(should_block_response_content_type("image/webp", policy))
        self.assertTrue(should_block_response_content_type("video/mp4; codecs=avc1", policy))
        self.assertFalse(should_block_response_content_type("text/html; charset=utf-8", policy))

    def test_never_blocks_critical_shomer_hosts(self) -> None:
        policy = ShomerProxyPolicy(allowlist_only=True, blocked_domains=frozenset({"shomer-plus.onrender.com"}))
        self.assertEqual(
            should_block_request("https://shomer-plus.onrender.com/dashboard", "shomer-plus.onrender.com", policy),
            (False, "critical_allow"),
        )


if __name__ == "__main__":
    unittest.main()
