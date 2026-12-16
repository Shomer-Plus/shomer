"""
Shomer+ Deep Content Proxy — Pure Zero-Log Filter Core (ADR-0021 / ADR-0022).

Strips inline base64 images, <img>/<video> tags, video iframes, and Google Search
Images/Videos/News/AI Mode tabs BEFORE a single pixel reaches the browser.
Zero-Log Contract: never logs or persists requested URLs or domains.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Iterable, Tuple
from urllib.parse import parse_qs, unquote_plus, urlparse

CRITICAL_ALLOW_HOSTS = (
    "shomer-plus.onrender.com",
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
)

BASE64_IMAGE_RE = re.compile(
    r"data:image/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+",
    re.IGNORECASE,
)
IMG_TAG_RE = re.compile(r"<img\b[^>]*>", re.IGNORECASE)
PICTURE_TAG_RE = re.compile(r"<picture\b[^>]*>.*?</picture>", re.IGNORECASE | re.DOTALL)
VIDEO_TAG_RE = re.compile(r"<video\b[^>]*>.*?</video>", re.IGNORECASE | re.DOTALL)
VIDEO_SELF_RE = re.compile(r"<video\b[^>]*/>", re.IGNORECASE)
VIDEO_IFRAME_RE = re.compile(
    r"<iframe\b[^>]*src=['\"][^'\"]*(?:youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|dailymotion\.com|tiktok\.com|twitch\.tv)[^'\"]*['\"][^>]*>.*?</iframe>",
    re.IGNORECASE | re.DOTALL,
)
GOOGLE_BLOCKED_TAB_LINK_RE = re.compile(
    r"<a\b[^>]*href=['\"][^'\"]*(?:tbm=(?:isch|vid|nws)|udm=(?:2|7|39|50))[^'\"]*['\"][^>]*>.*?</a>",
    re.IGNORECASE | re.DOTALL,
)

ZERO_FLASH_CSS_IMAGES = (
    "img,picture,svg[data-image]{display:none!important;visibility:hidden!important;}"
)
ZERO_FLASH_CSS_VIDEOS = (
    "video,iframe[src*='youtube'],iframe[src*='vimeo'],iframe[src*='tiktok']{display:none!important;}"
)
ZERO_FLASH_CSS_AI = (
    "[data-attrid*='ai'],[data-ai-overview],a[href*='udm=50']{display:none!important;}"
)
ZERO_FLASH_CSS_TABS_IMG = "a[href*='tbm=isch'],a[href*='udm=2']{display:none!important;}"
ZERO_FLASH_CSS_TABS_VID = "a[href*='tbm=vid'],a[href*='udm=7'],a[href*='udm=39']{display:none!important;}"
ZERO_FLASH_CSS_TABS_NWS = "a[href*='tbm=nws']{display:none!important;}"


@dataclass(frozen=True)
class ShomerProxyPolicy:
    block_images: bool = False
    block_videos: bool = False
    block_news: bool = False
    block_ai_mode: bool = False
    allowlist_only: bool = False
    blocked_domains: frozenset[str] = field(default_factory=frozenset)
    allowed_domains: frozenset[str] = field(default_factory=frozenset)
    blocked_keywords: frozenset[str] = field(default_factory=frozenset)


def _normalize_host(host: str) -> str:
    return host.strip().lower().rstrip(".")


def _domain_matches(host: str, domain_set: Iterable[str]) -> bool:
    norm = _normalize_host(host)
    if not norm:
        return False
    lookup = domain_set if isinstance(domain_set, (set, frozenset)) else set(domain_set)
    if norm in lookup:
        return True
    parts = norm.split(".")
    for i in range(1, len(parts) - 1):
        if ".".join(parts[i:]) in lookup:
            return True
    return False


def is_critical_shomer_host(host: str) -> bool:
    return _domain_matches(host, CRITICAL_ALLOW_HOSTS)


def should_block_request(url: str, host: str, policy: ShomerProxyPolicy) -> Tuple[bool, str]:
    """
    Evaluates an incoming HTTP/HTTPS request BEFORE any upstream bytes are returned.
    Returns `(blocked, reason)`.
    """
    norm_host = _normalize_host(host)
    if is_critical_shomer_host(norm_host):
        return (False, "critical_allow")

    parsed = urlparse(url)
    qs = parse_qs(parsed.query)

    # 1. Google Search Tab & AI Mode URL Guard (zero-flash HTTP 403)
    if "google." in norm_host:
        tbm = (qs.get("tbm", [""])[0] or "").lower()
        udm = (qs.get("udm", [""])[0] or "").lower()
        if policy.block_images and (tbm == "isch" or udm == "2" or norm_host.startswith("images.google.")):
            return (True, "google_images_blocked")
        if policy.block_videos and (tbm == "vid" or udm in ("7", "39")):
            return (True, "google_videos_blocked")
        if policy.block_news and (tbm == "nws" or norm_host.startswith("news.google.")):
            return (True, "google_news_blocked")
        if policy.block_ai_mode and (udm == "50" or norm_host.startswith("gemini.google.")):
            return (True, "google_ai_mode_blocked")

    # 2. Explicit domain blocklist (takes precedence even in allowlist mode)
    if _domain_matches(norm_host, policy.blocked_domains):
        return (True, "domain_blocked")

    # 3. Allowlist-only (Kosher mode)
    if policy.allowlist_only and not _domain_matches(norm_host, policy.allowed_domains):
        return (True, "not_in_allowlist")

    # 4. Search query keyword blocking (before page loads)
    if policy.blocked_keywords:
        search_q = " ".join(qs.get("q", []) + qs.get("query", []) + qs.get("p", []))
        decoded_q = unquote_plus(search_q).lower()
        if decoded_q:
            for kw in policy.blocked_keywords:
                if kw and kw.lower() in decoded_q:
                    return (True, "keyword_blocked")

    return (False, "allowed")


def should_block_response_content_type(content_type: str, policy: ShomerProxyPolicy) -> bool:
    """Blocks raw image/* or video/* binary streams before a single pixel reaches the browser."""
    ct = (content_type or "").split(";")[0].strip().lower()
    if policy.block_images and ct.startswith("image/"):
        return True
    if policy.block_videos and (
        ct.startswith("video/")
        or ct in ("application/vnd.apple.mpegurl", "application/x-mpegurl", "application/dash+xml")
    ):
        return True
    return False


def strip_html_content(html: str, policy: ShomerProxyPolicy) -> str:
    """
    Rewrites HTML on the fly to eliminate inline base64 image flashes, <video> embeds,
    and disallowed Google Search tabs (Images / Videos / News / AI Mode).
    """
    out = html
    css_parts = []

    if policy.block_images:
        out = BASE64_IMAGE_RE.sub("", out)
        out = PICTURE_TAG_RE.sub("", out)
        out = IMG_TAG_RE.sub("", out)
        css_parts.append(ZERO_FLASH_CSS_IMAGES)
        css_parts.append(ZERO_FLASH_CSS_TABS_IMG)

    if policy.block_videos:
        out = VIDEO_TAG_RE.sub("", out)
        out = VIDEO_SELF_RE.sub("", out)
        out = VIDEO_IFRAME_RE.sub("", out)
        css_parts.append(ZERO_FLASH_CSS_VIDEOS)
        css_parts.append(ZERO_FLASH_CSS_TABS_VID)

    if policy.block_news:
        css_parts.append(ZERO_FLASH_CSS_TABS_NWS)

    if policy.block_ai_mode:
        css_parts.append(ZERO_FLASH_CSS_AI)

    if policy.block_images or policy.block_videos or policy.block_news or policy.block_ai_mode:
        out = GOOGLE_BLOCKED_TAB_LINK_RE.sub("", out)

    if css_parts:
        style_tag = f"<style data-shomer-proxy=\"1\">{''.join(css_parts)}</style>"
        if "</head>" in out:
            out = out.replace("</head>", f"{style_tag}</head>", 1)
        else:
            out = style_tag + out

    return out


def render_blocked_html(reason: str) -> str:
    return (
        "<!DOCTYPE html><html lang='he' dir='rtl'><head><meta charset='utf-8'>"
        "<meta name='viewport' content='width=device-width,initial-scale=1'>"
        "<title>שומר+ · תוכן חסום</title>"
        "<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;"
        "font-family:system-ui,-apple-system,sans-serif;background:#070a0d;color:#f8fafc;text-align:center;padding:24px}"
        ".box{max-width:420px;padding:32px;border-radius:20px;background:#0e1318;border:1px solid #1e2936}"
        "h1{margin:0 0 10px;font-size:22px}p{margin:0;color:#94a3b8;font-size:14px;line-height:1.6}</style></head>"
        "<body><div class='box'><h1>תוכן זה חסום על ידי שומר+</h1>"
        f"<p>הגישה נחסמה לפני טעינת העמוד בהתאם להגדרות ההגנה שלך ({reason}).</p>"
        "</div></body></html>"
    )
