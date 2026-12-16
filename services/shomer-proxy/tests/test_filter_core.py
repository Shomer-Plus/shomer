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
    def test_blocks_google_images_videos_news_and_ai_mode_at_request_layer(self) -> None:
        policy = ShomerProxyPolicy(
            block_images=True,
            block_videos=True,
            block_news=True,
            block_ai_mode=True,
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
        # Regular web search remains allowed
        self.assertEqual(
            should_block_request("https://www.google.com/search?q=weather+jerusalem", "www.google.com", policy),
            (False, "allowed"),
        )

    def test_strips_inline_base64_images_videos_and_google_tabs_zero_flash(self) -> None:
        policy = ShomerProxyPolicy(block_images=True, block_videos=True, block_ai_mode=True)
        html = (
            "<html><head><title>Google</title></head><body>"
            "<a href='/search?q=test&udm=2'>Images</a>"
            "<a href='/search?q=test&udm=50'>AI Mode</a>"
            "<img src='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==' />"
            "<video src='https://cdn.example/v.mp4'></video>"
            "<iframe src='https://www.youtube.com/embed/dQw4w9WgXcQ'></iframe>"
            "<p>Safe text result</p></body></html>"
        )
        cleaned = strip_html_content(html, policy)
        self.assertNotIn("data:image/jpeg;base64", cleaned)
        self.assertNotIn("<img", cleaned)
        self.assertNotIn("<video", cleaned)
        self.assertNotIn("youtube.com/embed", cleaned)
        self.assertNotIn("udm=2'>Images</a>", cleaned)
        self.assertIn("Safe text result", cleaned)
        self.assertIn("data-shomer-proxy", cleaned)

    def test_blocks_raw_image_and_video_content_types(self) -> None:
        policy = ShomerProxyPolicy(block_images=True, block_videos=True)
        self.assertTrue(should_block_response_content_type("image/webp", policy))
        self.assertTrue(should_block_response_content_type("video/mp4; codecs=avc1", policy))
        self.assertTrue(should_block_response_content_type("application/vnd.apple.mpegurl", policy))
        self.assertFalse(should_block_response_content_type("text/html; charset=utf-8", policy))

    def test_never_blocks_critical_shomer_hosts(self) -> None:
        policy = ShomerProxyPolicy(allowlist_only=True, blocked_domains=frozenset({"shomer-plus.onrender.com"}))
        self.assertEqual(
            should_block_request("https://shomer-plus.onrender.com/dashboard", "shomer-plus.onrender.com", policy),
            (False, "critical_allow"),
        )


if __name__ == "__main__":
    unittest.main()
