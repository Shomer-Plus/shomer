"""
Shomer+ Deep Content Proxy — Pure Zero-Log Filter Core (ADR-0021 / ADR-0022 / ADR-0023).

Strips inline base64 images, <img>/<video> tags, video iframes, Google Search
Images/Videos/News/AI Mode/Shopping tabs, and Sponsored Results ('ממומן' / 'Sponsored',
#tads, .pla-unit, Bing .b_ad, Taboola/Outbrain/MGID/Criteo) BEFORE a single pixel
reaches the browser, with CSP nonce-aware <head> CSS injection.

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

AD_NETWORK_DOMAINS = frozenset({
    "googlesyndication.com",
    "googleadservices.com",
    "doubleclick.net",
    "doubleclick.com",
    "googletagservices.com",
    "2mdn.net",
    "adservice.google.com",
    "ads.google.com",
    "fundingchoicesmessages.google.com",
    "taboola.com",
    "taboolasyndication.com",
    "tblcontent.com",
    "outbrain.com",
    "outbrainimg.com",
    "outbrain.org",
    "mgid.com",
    "mgid.net",
    "criteo.com",
    "criteo.net",
    "bat.bing.com",
    "ads.microsoft.com",
    "bingads.microsoft.com",
    "msads.net",
    "adnxs.com",
    "amazon-adsystem.com",
})

AD_HOST_RE = re.compile(
    r"^(?:adservice|ads|pagead\d*)\.google\.[a-z.]{2,}$"
    r"|^(?:[a-z0-9-]+\.)?(?:googlesyndication|googleadservices|doubleclick|taboola|taboolasyndication|outbrain|outbrainimg|mgid|criteo)\.[a-z.]{2,}$"
    r"|^bat\.bing\.com$",
    re.IGNORECASE,
)

AD_URL_PATH_RE = re.compile(
    r"(?:"
    r"/(?:aclk|pagead/|pcs/click|adsid/|async/bgasy|async/ad[a-z0-9_-]*)"
    r"|/aclick(?:\?|$)"
    r"|/(?:adsbygoogle|gpt|pubads_impl|taboola|outbrain|mgid|criteo)[^/]*\.js(?:\?|$)"
    r")",
    re.IGNORECASE,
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
    r"<a\b[^>]*href=['\"][^'\"]*(?:tbm=(?:isch|vid|nws|shop)|udm=(?:2|7|28|39|50))[^'\"]*['\"][^>]*>.*?</a>",
    re.IGNORECASE | re.DOTALL,
)

AD_SCRIPT_SRC_RE = re.compile(
    r"<script\b[^>]*\bsrc\s*=\s*['\"]?[^'\"\s>]*(?:"
    r"googlesyndication\.com|googleadservices\.com|doubleclick\.net|"
    r"googletagservices\.com|adservice\.google\.|"
    r"taboola\.com|taboolasyndication\.com|"
    r"outbrain\.com|outbrainimg\.com|"
    r"mgid\.com|mgid\.net|"
    r"criteo\.com|criteo\.net|"
    r"bat\.bing\.com|ads\.microsoft\.com"
    r")[^'\"\s>]*['\"]?[^>]*>.*?</script>",
    re.IGNORECASE | re.DOTALL,
)
AD_INLINE_SCRIPT_RE = re.compile(
    r"<script\b[^>]*>(?:(?!</script>).)*(?:"
    r"adsbygoogle\s*=|window\.adsbygoogle|"
    r"_taboola\s*=|window\._taboola|"
    r"OBR\.extern|outbrain\.com/outbrain\.js|"
    r"_mgq\s*=|jsc\.mgid\.com|"
    r"Criteo\.DisplayAd|static\.criteo\.net|"
    r"googletag\.defineSlot"
    r")(?:(?!</script>).)*</script>",
    re.IGNORECASE | re.DOTALL,
)
AD_IFRAME_RE = re.compile(
    r"<iframe\b[^>]*(?:"
    r"\bsrc\s*=\s*['\"]?[^'\"\s>]*(?:googlesyndication|googleadservices|doubleclick|taboola|outbrain|mgid|criteo)[^'\"\s>]*|"
    r"\bid\s*=\s*['\"]?(?:google_ads_iframe|aswift_)[^'\"\s>]*"
    r")[^>]*>.*?</iframe>",
    re.IGNORECASE | re.DOTALL,
)
ADSBYGOOGLE_INS_RE = re.compile(
    r"<ins\b[^>]*\bclass\s*=\s*['\"][^'\"]*\badsbygoogle\b[^'\"]*['\"][^>]*>.*?</ins>",
    re.IGNORECASE | re.DOTALL,
)
AD_LINK_HINT_RE = re.compile(
    r"<link\b[^>]*\bhref\s*=\s*['\"]?[^'\"\s>]*(?:"
    r"googlesyndication\.com|googleadservices\.com|doubleclick\.net|"
    r"taboola\.com|outbrain\.com|mgid\.com|criteo\.com|criteo\.net"
    r")[^'\"\s>]*['\"]?[^>]*/?>",
    re.IGNORECASE,
)

AD_CONTAINER_OPEN_RE = re.compile(
    r"<(?P<tag>div|section|aside|li|g-scrolling-carousel)\b[^>]*?(?:"
    r"\bid\s*=\s*['\"]?(?:tads|tadsb|tvcap|bottomads|taboola-[^'\"\s>]*|outbrain_widget[^'\"\s>]*|div-gpt-ad[^'\"\s>]*|mgid[^'\"\s>]*)['\"\s>]"
    r"|\bclass\s*=\s*['\"][^'\"]*\b(?:pla-unit|pla-unit-container|commercial-unit-desktop-top|commercial-unit-desktop-rhs|commercial-unit-mobile-top|commercial-unit-mobile-bottom|cu-container|uEierd|b_ad|b_adTop|b_adBottom|b_adLastChild|sb_adTA|OUTBRAIN|trc_rbox|trc_related_container|mgbox)\b[^'\"]*['\"]"
    r"|\bdata-text-ad\b"
    r"|\bdata-pcu\b"
    r"|\bdata-ad-slot\b"
    r"|\baria-label\s*=\s*['\"](?:Ads|מודעות|Sponsored|ממומן)['\"]"
    r")[^>]*>",
    re.IGNORECASE,
)

SERP_CARD_OPEN_RE = re.compile(
    r"<(?P<tag>div|li)\b[^>]*?(?:"
    r"\bclass\s*=\s*['\"][^'\"]*\b(?:mnr-c|b_algo)\b[^'\"]*['\"]"
    r"|\bdata-hveid\s*="
    r")[^>]*>",
    re.IGNORECASE,
)
SPONSORED_BADGE_RE = re.compile(
    r">\s*(?:ממומן|מודעה|מודעות|Sponsored|Ad|Ads)\s*</(?:span|div|b|strong|a|p)>",
    re.IGNORECASE,
)
AD_CLICK_HINT_RE = re.compile(
    r"(?:href\s*=\s*['\"][^'\"]*(?:/aclk\b|googleadservices\.com|/aclick\b|/pcs/click)|data-rw\s*=|data-ae\s*=|\bb_adSlug\b|\bdata-text-ad\b)",
    re.IGNORECASE,
)

HEAD_OPEN_RE = re.compile(r"(<head\b[^>]*>)", re.IGNORECASE)
STYLE_NONCE_RE = re.compile(
    r"<(?:style|script)\b[^>]*\bnonce\s*=\s*['\"]([^'\"]+)['\"]",
    re.IGNORECASE,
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
ZERO_FLASH_CSS_ADS = (
    "#tads,#tadsb,#tvcap,#bottomads,"
    "#taw .commercial-unit-desktop-top,#rhs .commercial-unit-desktop-rhs,#rhs .cu-container,"
    "[data-text-ad],[data-pcu],[data-ta-slot],[data-ad-slot],[data-ad-client],[data-google-query-id],"
    "[aria-label='Ads'],[aria-label='מודעות'],[aria-label='Sponsored'],[aria-label='ממומן'],"
    ".uEierd,.ads-ad,.ads-fr,"
    ".pla-unit,.pla-unit-container,.pla-hovercard-content-ellip,"
    ".commercial-unit-desktop-top,.commercial-unit-desktop-rhs,"
    ".commercial-unit-mobile-top,.commercial-unit-mobile-bottom,"
    ".cu-container,.top-pla-group-inner,"
    "g-scrolling-carousel:has(.pla-unit),g-scrolling-carousel:has([data-pcu]),"
    "div.mnr-c:has(> div[data-text-ad]),div.mnr-c:has(a[href*='/aclk']),div.mnr-c:has(a[href*='googleadservices.com']),"
    "div[data-hveid]:has(> .uEierd),div[data-hveid]:has(> div > [data-text-ad]),"
    "a[href*='tbm=shop'],a[href*='udm=28'],"
    "ins.adsbygoogle,"
    "iframe[id^='google_ads_iframe'],iframe[id^='aswift_'],"
    "iframe[src*='googlesyndication.com'],iframe[src*='googleadservices.com'],iframe[src*='doubleclick.net'],"
    "div[id^='div-gpt-ad'],div[id^='google_ads_iframe'],"
    ".b_ad,.b_adTop,.b_adBottom,.b_adLastChild,.sb_adTA,.b_adSlug,.b_ad_label,"
    "li.b_ad,li.b_algo:has(.b_adSlug),li.b_algo:has(a[href*='/aclick']),"
    "[id^='taboola-'],[class*='taboola'],.trc_rbox,.trc_related_container,"
    ".OUTBRAIN,[data-widget-id][data-ob-template],[class*='outbrain'],[id^='outbrain_widget'],"
    "[id^='mgid'],[class*='mgid'],[class*='mgbox'],"
    ".criteo-ad,[id^='criteo'],"
    "iframe[src*='taboola.com'],iframe[src*='outbrain.com'],iframe[src*='mgid.com'],"
    "iframe[src*='criteo.com'],iframe[src*='criteo.net']"
    "{display:none!important;visibility:hidden!important;opacity:0!important;"
    "height:0!important;max-height:0!important;overflow:hidden!important;"
    "margin:0!important;padding:0!important;border:0!important;pointer-events:none!important;}"
)


@dataclass(frozen=True)
class ShomerProxyPolicy:
    block_images: bool = False
    block_videos: bool = False
    block_news: bool = False
    block_ai_mode: bool = False
    block_ads: bool = True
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


def _find_balanced_close(html: str, tag: str, start_after_open: int) -> int:
    """Returns end index of the matching </tag>, or -1 if malformed/unclosed."""
    token_re = re.compile(rf"</?{re.escape(tag)}\b[^>]*>", re.IGNORECASE)
    depth = 1
    for m in token_re.finditer(html, start_after_open):
        tok = m.group(0)
        if tok.startswith("</"):
            depth -= 1
            if depth == 0:
                return m.end()
        elif not tok.endswith("/>"):
            depth += 1
    return -1


def _strip_balanced_elements(html: str, open_re: re.Pattern[str]) -> str:
    out: list[str] = []
    pos = 0
    while True:
        m = open_re.search(html, pos)
        if not m:
            out.append(html[pos:])
            break
        tag = m.group("tag").lower()
        end_idx = _find_balanced_close(html, tag, m.end())
        if end_idx == -1:
            out.append(html[pos : m.end()])
            pos = m.end()
        else:
            out.append(html[pos : m.start()])
            pos = end_idx
    return "".join(out)


def _strip_obfuscated_sponsored_cards(html: str) -> str:
    """Drops leaf SERP cards that contain BOTH a Sponsored/ממומן badge AND an ad-click hint."""
    out: list[str] = []
    pos = 0
    while True:
        m = SERP_CARD_OPEN_RE.search(html, pos)
        if not m:
            out.append(html[pos:])
            break
        tag = m.group("tag").lower()
        end_idx = _find_balanced_close(html, tag, m.end())
        if end_idx == -1:
            out.append(html[pos : m.end()])
            pos = m.end()
            continue
        block = html[m.start() : end_idx]
        if (
            len(block) < 25000
            and SPONSORED_BADGE_RE.search(block)
            and AD_CLICK_HINT_RE.search(block)
        ):
            out.append(html[pos : m.start()])
            pos = end_idx
        else:
            out.append(html[pos : m.end()])
            pos = m.end()
    return "".join(out)


def should_block_request(url: str, host: str, policy: ShomerProxyPolicy) -> Tuple[bool, str]:
    """Evaluates an incoming HTTP/HTTPS request BEFORE any upstream bytes are returned."""
    norm_host = _normalize_host(host)
    if is_critical_shomer_host(norm_host):
        return (False, "critical_allow")

    parsed = urlparse(url)
    qs = parse_qs(parsed.query)

    # 1. Ad networks & first-party ad-click endpoints (/aclk, /pagead/, /aclick)
    if policy.block_ads:
        if _domain_matches(norm_host, AD_NETWORK_DOMAINS) or AD_HOST_RE.match(norm_host):
            return (True, "ad_network_blocked")
        path_and_query = parsed.path + (f"?{parsed.query}" if parsed.query else "")
        if AD_URL_PATH_RE.search(path_and_query):
            return (True, "ad_endpoint_blocked")

    # 2. Google Search Tab, Shopping PLA & AI Mode URL Guard (zero-flash HTTP 403)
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
        if policy.block_ads and (tbm == "shop" or udm == "28" or norm_host.startswith("shopping.google.")):
            return (True, "google_shopping_ads_blocked")

    # 3. Explicit domain blocklist
    if _domain_matches(norm_host, policy.blocked_domains):
        return (True, "domain_blocked")

    # 4. Allowlist-only (Kosher mode)
    if policy.allowlist_only and not _domain_matches(norm_host, policy.allowed_domains):
        return (True, "not_in_allowlist")

    # 5. Search query keyword blocking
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
    Google Search tabs, and Sponsored / Shopping / Native Ad containers BEFORE first paint.
    """
    out = html
    css_parts = []

    if policy.block_ads:
        out = AD_SCRIPT_SRC_RE.sub("", out)
        out = AD_INLINE_SCRIPT_RE.sub("", out)
        out = AD_IFRAME_RE.sub("", out)
        out = ADSBYGOOGLE_INS_RE.sub("", out)
        out = AD_LINK_HINT_RE.sub("", out)
        out = _strip_balanced_elements(out, AD_CONTAINER_OPEN_RE)
        out = _strip_obfuscated_sponsored_cards(out)
        css_parts.append(ZERO_FLASH_CSS_ADS)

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

    if policy.block_images or policy.block_videos or policy.block_news or policy.block_ai_mode or policy.block_ads:
        out = GOOGLE_BLOCKED_TAB_LINK_RE.sub("", out)

    if css_parts:
        nonce_match = STYLE_NONCE_RE.search(out)
        nonce_attr = f' nonce="{nonce_match.group(1)}"' if nonce_match else ""
        style_tag = f'<style data-shomer-proxy="1"{nonce_attr}>{"".join(css_parts)}</style>'
        if HEAD_OPEN_RE.search(out):
            out = HEAD_OPEN_RE.sub(lambda m: m.group(1) + style_tag, out, count=1)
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
