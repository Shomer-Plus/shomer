package org.shomer.android

import java.util.Locale

/**
 * Pure Kotlin Pre-Render HTML & DOM Sanitizer (ADR-0025).
 *
 * Strips inline base64 images, <img>/<video>/video <iframe>, Google Search tabs
 * (Images/Videos/Shopping/News/AI Mode), and Sponsored Results ('ממומן' / 'Sponsored',
 * #tads, .pla-unit, .b_ad, Taboola/Outbrain) BEFORE WebView parses a single DOM node.
 *
 * Zero Android framework imports so every rule is 100% unit-tested on JVM in CI.
 */
object HtmlDomSanitizer {

    data class Config(
        val blockImages: Boolean = false,
        val blockVideos: Boolean = false,
        val blockNews: Boolean = false,
        val blockAiMode: Boolean = false,
        val blockShopping: Boolean = true,
        val blockAds: Boolean = true,
        val allowlistOnly: Boolean = false,
        val blockedDomains: Set<String> = emptySet(),
        val allowedDomains: Set<String> = emptySet(),
        val criticalServerHost: String = "shomer-plus.onrender.com",
    )

    private val BASE64_IMG_RE = Regex("data:image/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\\s]+", RegexOption.IGNORE_CASE)
    private val IMG_TAG_RE = Regex("<img\\b[^>]*>", RegexOption.IGNORE_CASE)
    private val PICTURE_TAG_RE = Regex("<picture\\b[^>]*>.*?</picture>", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
    private val VIDEO_TAG_RE = Regex("<video\\b[^>]*>.*?</video>", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
    private val VIDEO_IFRAME_RE = Regex(
        "<iframe\\b[^>]*src=['\"][^'\"]*(?:youtube\\.com|youtu\\.be|youtube-nocookie\\.com|vimeo\\.com|dailymotion\\.com|tiktok\\.com|twitch\\.tv)[^'\"]*['\"][^>]*>.*?</iframe>",
        setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL),
    )
    private val YOUTUBE_SHORTS_SHELF_OPEN_RE = Regex(
        "<(?<tag>ytd-reel-shelf-renderer|ytm-reel-shelf-renderer)\\b[^>]*>",
        RegexOption.IGNORE_CASE,
    )
    private val YOUTUBE_SHORTS_LINK_RE = Regex(
        "<a\\b[^>]*href=['\"][^'\"]*/shorts/[^'\"]*['\"][^>]*>.*?</a>",
        setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL),
    )
    private val AD_SCRIPT_RE = Regex(
        "<script\\b[^>]*\\bsrc\\s*=\\s*['\"]?[^'\"\\s>]*(?:googlesyndication\\.com|googleadservices\\.com|doubleclick\\.net|googletagservices\\.com|adservice\\.google\\.|taboola\\.com|outbrain\\.com|mgid\\.com|criteo\\.com|criteo\\.net|bat\\.bing\\.com)[^'\"\\s>]*['\"]?[^>]*>.*?</script>",
        setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL),
    )
    private val ADSBYGOOGLE_INS_RE = Regex(
        "<ins\\b[^>]*\\bclass\\s*=\\s*['\"][^'\"]*\\badsbygoogle\\b[^'\"]*['\"][^>]*>.*?</ins>",
        setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL),
    )
    private val GOOGLE_BLOCKED_TAB_LINK_RE = Regex(
        "<a\\b[^>]*href=['\"][^'\"]*(?:tbm=(?:isch|vid|nws|shop)|udm=(?:2|7|28|39|50))[^'\"]*['\"][^>]*>.*?</a>",
        setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL),
    )
    private val AD_CONTAINER_OPEN_RE = Regex(
        "<(?<tag>div|section|aside|li|g-scrolling-carousel)\\b[^>]*?(?:" +
            "\\bid\\s*=\\s*['\"]?(?:tads|tadsb|tvcap|bottomads|taboola-[^'\"\\s>]*|outbrain_widget[^'\"\\s>]*|div-gpt-ad[^'\"\\s>]*|mgid[^'\"\\s>]*)['\"\\s>]" +
            "|\\bclass\\s*=\\s*['\"][^'\"]*\\b(?:pla-unit|pla-unit-container|commercial-unit-desktop-top|commercial-unit-mobile-top|cu-container|uEierd|b_ad|b_adTop|b_adBottom|OUTBRAIN|trc_rbox|mgbox)\\b[^'\"]*['\"]" +
            "|\\bdata-text-ad\\b" +
            "|\\bdata-pcu\\b" +
            "|\\baria-label\\s*=\\s*['\"](?:Ads|מודעות|Sponsored|ממומן)['\"]" +
            ")[^>]*>",
        RegexOption.IGNORE_CASE,
    )
    private val AI_CONTAINER_OPEN_RE = Regex(
        "<(?<tag>div|section|aside)\\b[^>]*?(?:" +
            "\\bdata-attrid\\s*=\\s*['\"][^'\"]*ai[^'\"]*['\"]" +
            "|\\bdata-ai-overview\\b" +
            "|\\bdata-mcpr\\b" +
            "|\\baria-label\\s*=\\s*['\"][^'\"]*(?:AI Mode|AI Overview|מצב AI|סקירה של AI|סקירת AI)[^'\"]*['\"]" +
            ")[^>]*>",
        RegexOption.IGNORE_CASE,
    )
    private val SERP_CARD_OPEN_RE = Regex(
        "<(?<tag>div|li)\\b[^>]*?(?:\\bclass\\s*=\\s*['\"][^'\"]*\\b(?:mnr-c|b_algo)\\b[^'\"]*['\"]|\\bdata-hveid\\s*=|\\bdata-ved\\s*=)[^>]*>",
        RegexOption.IGNORE_CASE,
    )
    private val SPONSORED_BADGE_RE = Regex(
        ">\\s*(?:ממומן|מודעה|מודעות|תוצאה ממומנת|מוצרים ממומנים|Sponsored|Sponsored result|Sponsored products|Ad|Ads)\\s*[·•:\\-]?\\s*</(?:span|div|b|strong|a|p)>",
        RegexOption.IGNORE_CASE,
    )
    private val AD_CLICK_HINT_RE = Regex(
        "(?:href\\s*=\\s*['\"][^'\"]*(?:/aclk\\b|googleadservices\\.com|/aclick\\b|/pcs/click)|data-rw\\s*=|data-ae\\s*=|\\bb_adSlug\\b|\\bdata-text-ad\\b)",
        RegexOption.IGNORE_CASE,
    )
    private val HEAD_OPEN_RE = Regex("(<head\\b[^>]*>)", RegexOption.IGNORE_CASE)
    private val STYLE_NONCE_RE = Regex("<(?:style|script)\\b[^>]*\\bnonce\\s*=\\s*['\"]([^'\"]+)['\"]", RegexOption.IGNORE_CASE)
    private val IMAGE_EXT_RE = Regex("\\.(?:jpg|jpeg|png|gif|webp|avif|bmp|ico)(?:\\?|$)", RegexOption.IGNORE_CASE)
    private val VIDEO_EXT_RE = Regex("\\.(?:mp4|webm|m3u8|mpd|mov|mkv)(?:\\?|$)", RegexOption.IGNORE_CASE)

    fun extractHostFromUrl(rawUrl: String): String {
        val trimmed = rawUrl.trim()
        val afterScheme = trimmed.substringAfter("://", trimmed)
        val authority = afterScheme.substringBefore('/').substringBefore('?').substringBefore('#')
        return authority.substringBefore(':').lowercase(Locale.US).trimEnd('.')
    }

    /**
     * Checks whether `host` matches any explicitly allowlisted domain (exact or subdomain).
     */
    fun isHostAllowlisted(host: String, allowedDomains: Set<String>): Boolean {
        if (host.isEmpty() || allowedDomains.isEmpty()) return false
        val h = host.lowercase(Locale.US).trimEnd('.')
        var current = h
        while (current.isNotEmpty()) {
            if (allowedDomains.contains(current)) return true
            val dot = current.indexOf('.')
            if (dot <= 0) break
            current = current.substring(dot + 1)
        }
        return false
    }

    /**
     * Allowlist Full-Media Policy:
     * When a user explicitly allowlists a trusted website (e.g. `dirshu.co.il`),
     * all of its images, videos, and content are permitted — while ad/tracker blocking stays active!
     * Checks both the request URL host and its HTTP `Referer` host (so CDN images/videos
     * loaded by an allowlisted page also render cleanly).
     */
    fun effectiveConfigForRequest(rawUrl: String, referer: String?, config: Config): Config {
        val host = extractHostFromUrl(rawUrl)
        val refHost = if (!referer.isNullOrBlank()) extractHostFromUrl(referer) else ""
        val trusted = isHostAllowlisted(host, config.allowedDomains) ||
            isHostAllowlisted(refHost, config.allowedDomains)
        if (!trusted) return config
        return config.copy(
            blockImages = false,
            blockVideos = false,
            blockNews = false,
            blockShopping = false,
            blockAiMode = false,
        )
    }

    /**
     * Pre-fetch URL decision executed BEFORE 1 byte leaves the device.
     * Returns `null` if allowed, or a short reason string if blocked.
     */
    fun getBlockReasonForUrl(rawUrl: String, config: Config, isMainFrame: Boolean): String? {
        val url = rawUrl.trim()
        if (url.isEmpty()) return null
        val lower = url.lowercase(Locale.US)
        if (lower.startsWith("about:") || lower.startsWith("data:") || lower.startsWith("blob:")) {
            if (config.blockImages && lower.startsWith("data:image/")) return "image_blocked"
            return null
        }

        val host = extractHostFromUrl(url)
        if (host.isEmpty()) return null

        // Anti-Lockout: never block Shomer+ server
        val critical = config.criticalServerHost.lowercase(Locale.US)
        if (host == critical || host.endsWith(".$critical")) return null

        // 1. Ad-click redirects & ad networks
        if (config.blockAds && AppGuardMatcher.isBlockedAdRedirectUrl(url)) {
            return "ad_blocked"
        }

        // 1b. YouTube Shorts blocking when video filtering is active (ADR-0029)
        if (config.blockVideos && (host == "youtube.com" || host.endsWith(".youtube.com")) && lower.contains("/shorts/")) {
            return "youtube_shorts_blocked"
        }

        // 2. Google Search blocked tabs (Images / Videos / News / AI Mode / Shopping)
        if (AppGuardMatcher.isBlockedGoogleSearchUrl(
                rawUrl = url,
                blockImages = config.blockImages,
                blockVideos = config.blockVideos,
                blockNews = config.blockNews,
                blockAiMode = config.blockAiMode,
                blockShopping = config.blockShopping,
            )
        ) {
            return "google_tab_blocked"
        }

        // 3. Policy domain evaluation (same deterministic rules as VPN DNS!)
        if (DnsPacketProcessor.shouldBlockDomain(
                rawDomain = host,
                normalizedBlocked = config.blockedDomains,
                normalizedAllowed = config.allowedDomains,
                criticalServerHost = config.criticalServerHost,
                allowlistOnly = config.allowlistOnly,
            )
        ) {
            return "domain_blocked"
        }

        // 4. Subresource image / video blocking before fetch
        if (!isMainFrame) {
            if (config.blockImages && IMAGE_EXT_RE.containsMatchIn(lower)) return "image_blocked"
            if (config.blockVideos && VIDEO_EXT_RE.containsMatchIn(lower)) return "video_blocked"
        }

        return null
    }

    /**
     * Rewrites HTML BEFORE Chromium WebView parses a single DOM node — zero flash!
     */
    fun sanitizeHtml(html: String, config: Config): String {
        var out = html
        val css = StringBuilder()

        if (config.blockAds) {
            out = AD_SCRIPT_RE.replace(out, "")
            out = ADSBYGOOGLE_INS_RE.replace(out, "")
            out = stripBalancedElements(out, AD_CONTAINER_OPEN_RE)
            out = stripObfuscatedSponsoredCards(out)
            css.append(
                "#tads,#tadsb,#tvcap,#bottomads,[data-text-ad],[data-pcu],[aria-label='Ads'],[aria-label='מודעות'],[aria-label='Sponsored'],[aria-label='ממומן']," +
                    ".uEierd,.ads-ad,.pla-unit,.pla-unit-container,.commercial-unit-desktop-top,.commercial-unit-mobile-top,.cu-container," +
                    "g-scrolling-carousel:has(.pla-unit),div.mnr-c:has(a[href*='/aclk']),div.mnr-c:has(a[href*='googleadservices.com'])," +
                    "a[href*='tbm=shop'],a[href*='udm=28'],ins.adsbygoogle,.b_ad,.b_adTop,.OUTBRAIN,[id^='taboola-'],[class*='taboola']" +
                    "{display:none!important;height:0!important;overflow:hidden!important;}",
            )
        }

        if (config.blockImages) {
            out = BASE64_IMG_RE.replace(out, "")
            out = PICTURE_TAG_RE.replace(out, "")
            out = IMG_TAG_RE.replace(out, "")
            css.append("img,picture,a[href*='tbm=isch'],a[href*='udm=2']{display:none!important;}")
        }

        if (config.blockVideos) {
            out = VIDEO_TAG_RE.replace(out, "")
            out = VIDEO_IFRAME_RE.replace(out, "")
            out = stripBalancedElements(out, YOUTUBE_SHORTS_SHELF_OPEN_RE)
            out = YOUTUBE_SHORTS_LINK_RE.replace(out, "")
            css.append("video,iframe[src*='youtube'],iframe[src*='vimeo'],iframe[src*='tiktok'],ytd-reel-shelf-renderer,ytm-reel-shelf-renderer,a[href*='/shorts/'],a[href*='tbm=vid'],a[href*='udm=7'],a[href*='udm=39']{display:none!important;}")
        }

        if (config.blockNews) {
            css.append("a[href*='tbm=nws']{display:none!important;}")
        }

        if (config.blockAiMode) {
            out = stripBalancedElements(out, AI_CONTAINER_OPEN_RE)
            css.append(
                "[data-attrid*='ai'],[data-ai-overview],[data-mcpr]," +
                    "[aria-label*='AI Mode'],[aria-label*='AI Overview'],[aria-label*='מצב AI'],[aria-label*='סקירה של AI'],[aria-label*='סקירת AI']," +
                    "a[href*='udm=50'],div:has(> a[href*='udm=50']),[role='listitem']:has(a[href*='udm=50'])" +
                    "{display:none!important;height:0!important;overflow:hidden!important;}",
            )
        }

        // Precision per-flag Google tab link stripping (ADR-0029: never strip tabs when only blockAds=true)
        if (config.blockImages || config.blockVideos || config.blockNews || config.blockAiMode || config.blockShopping) {
            val patterns = mutableListOf<String>()
            if (config.blockImages) patterns.add("tbm=isch|udm=2\\b")
            if (config.blockVideos) patterns.add("tbm=vid|udm=7\\b|udm=39\\b")
            if (config.blockNews) patterns.add("tbm=nws")
            if (config.blockShopping) patterns.add("tbm=shop|udm=28\\b")
            if (config.blockAiMode) patterns.add("udm=50\\b")
            if (patterns.isNotEmpty()) {
                val tabRe = Regex(
                    "<a\\b[^>]*href=['\"][^'\"]*(?:${patterns.joinToString("|")})[^'\"]*['\"][^>]*>.*?</a>",
                    setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL),
                )
                out = tabRe.replace(out, "")
            }
        }

        if (css.isNotEmpty()) {
            val nonceMatch = STYLE_NONCE_RE.find(out)
            val nonceAttr = if (nonceMatch != null) " nonce=\"${nonceMatch.groupValues[1]}\"" else ""
            val styleTag = "<style data-shomer-dom=\"1\"$nonceAttr>$css</style>"
            val cleanerJs = buildDynamicDomCleanerJs(config)
            val scriptTag = if (cleanerJs.isNotEmpty()) "<script data-shomer-dom=\"1\"$nonceAttr>$cleanerJs</script>" else ""
            val injection = "$styleTag$scriptTag"
            val headMatch = HEAD_OPEN_RE.find(out)
            out = if (headMatch != null) {
                val idx = headMatch.range.last + 1
                out.substring(0, idx) + injection + out.substring(idx)
            } else {
                "$injection$out"
            }
        }

        return out
    }

    /**
     * Lightweight MutationObserver DOM Cleaner JS injected onPageStarted to remove any
     * dynamically JS-rendered Sponsored cards, AI Overviews, or blocked elements in real time.
     */
    fun buildDynamicDomCleanerJs(config: Config): String {
        val selectors = mutableListOf<String>()
        if (config.blockAds) {
            selectors.addAll(
                listOf(
                    "#tads", "#tadsb", "#tvcap", "#bottomads", "[data-text-ad]", "[data-pcu]",
                    ".pla-unit", ".commercial-unit-mobile-top", ".commercial-unit-desktop-top",
                    ".uEierd", "ins.adsbygoogle", ".b_ad", ".OUTBRAIN", "[id^='taboola-']",
                    "a[href*='tbm=shop']", "a[href*='udm=28']",
                ),
            )
        }
        if (config.blockImages) {
            selectors.addAll(listOf("img", "picture", "a[href*='tbm=isch']", "a[href*='udm=2']"))
        }
        if (config.blockVideos) {
            selectors.addAll(
                listOf(
                    "video", "iframe[src*='youtube']",
                    "ytd-reel-shelf-renderer", "ytm-reel-shelf-renderer", "a[href*='/shorts/']",
                    "a[href*='tbm=vid']", "a[href*='udm=7']", "a[href*='udm=39']",
                ),
            )
        }
        if (config.blockNews) {
            selectors.add("a[href*='tbm=nws']")
        }
        if (config.blockAiMode) {
            selectors.addAll(
                listOf(
                    "[data-attrid*='ai']",
                    "[data-ai-overview]",
                    "[data-mcpr]",
                    "[aria-label*='AI Mode']",
                    "[aria-label*='AI Overview']",
                    "[aria-label*='מצב AI']",
                    "[aria-label*='סקירה של AI']",
                    "[aria-label*='סקירת AI']",
                    "a[href*='udm=50']",
                ),
            )
        }
        if (selectors.isEmpty()) return ""
        val joined = selectors.joinToString(",")
        return """
            (function(){
              if(window.__shomerDomGuard) return;
              window.__shomerDomGuard = true;
              var sel = "$joined";
              function clean(){
                try{
                  document.querySelectorAll(sel).forEach(function(el){ el.remove(); });
                  document.querySelectorAll('div[data-hveid],div.mnr-c').forEach(function(card){
                    var txt = card.innerText || '';
                    if((txt.indexOf('ממומן') !== -1 || txt.indexOf('Sponsored') !== -1) && card.querySelector('a[href*="/aclk"],a[href*="googleadservices.com"]')){
                      card.remove();
                    }
                  });
                }catch(e){}
              }
              clean();
              new MutationObserver(clean).observe(document.documentElement || document, {childList:true, subtree:true});
            })();
        """.trimIndent()
    }

    fun renderBlockedPageHtml(reason: String, isHe: Boolean): String {
        val title = if (isHe) "תוכן זה נחסם לפני הטעינה" else "Blocked Before Loading"
        val body = if (isHe) {
            "שומר+ חסם את העמוד בהתאם להגדרות ההגנה שלך — אף פיקסל לא נטען."
        } else {
            "Shomer+ blocked this page before a single byte loaded."
        }
        val dir = if (isHe) "rtl" else "ltr"
        return "<!DOCTYPE html><html dir='$dir'><head><meta charset='utf-8'>" +
            "<meta name='viewport' content='width=device-width,initial-scale=1'>" +
            "<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;" +
            "font-family:system-ui,-apple-system,sans-serif;background:#070a0d;color:#f8fafc;text-align:center;padding:24px}" +
            ".box{max-width:380px;padding:28px;border-radius:20px;background:#0e1318;border:1px solid #1e2936}" +
            ".badge{width:56px;height:56px;border-radius:50%;background:#0a2920;border:1px solid #10b981;color:#10b981;" +
            "display:inline-flex;align-items:center;justify-content:center;font-size:26px;font-weight:700;margin-bottom:16px}" +
            "h1{margin:0 0 8px;font-size:20px}p{margin:0;color:#94a3b8;font-size:14px;line-height:1.6}</style></head>" +
            "<body><div class='box'><div class='badge'>✓</div><h1>$title</h1><p>$body</p></div></body></html>"
    }

    private fun findBalancedClose(html: String, tag: String, startAfterOpen: Int): Int {
        val tokenRe = Regex("</?${Regex.escape(tag)}\\b[^>]*>", RegexOption.IGNORE_CASE)
        var depth = 1
        var m = tokenRe.find(html, startAfterOpen)
        while (m != null) {
            val tok = m.value
            if (tok.startsWith("</")) {
                depth--
                if (depth == 0) return m.range.last + 1
            } else if (!tok.endsWith("/>")) {
                depth++
            }
            m = m.next()
        }
        return -1
    }

    private fun stripBalancedElements(html: String, openRe: Regex): String {
        val sb = StringBuilder(html.length)
        var pos = 0
        while (true) {
            val m = openRe.find(html, pos)
            if (m == null) {
                sb.append(html, pos, html.length)
                break
            }
            val tag = (m.groups["tag"]?.value ?: "div").lowercase(Locale.US)
            val endIdx = findBalancedClose(html, tag, m.range.last + 1)
            if (endIdx == -1) {
                sb.append(html, pos, m.range.last + 1)
                pos = m.range.last + 1
            } else {
                sb.append(html, pos, m.range.first)
                pos = endIdx
            }
        }
        return sb.toString()
    }

    private fun stripObfuscatedSponsoredCards(html: String): String {
        val sb = StringBuilder(html.length)
        var pos = 0
        while (true) {
            val m = SERP_CARD_OPEN_RE.find(html, pos)
            if (m == null) {
                sb.append(html, pos, html.length)
                break
            }
            val tag = (m.groups["tag"]?.value ?: "div").lowercase(Locale.US)
            val endIdx = findBalancedClose(html, tag, m.range.last + 1)
            if (endIdx == -1) {
                sb.append(html, pos, m.range.last + 1)
                pos = m.range.last + 1
                continue
            }
            val block = html.substring(m.range.first, endIdx)
            if (block.length < 25_000 && SPONSORED_BADGE_RE.containsMatchIn(block) && AD_CLICK_HINT_RE.containsMatchIn(block)) {
                sb.append(html, pos, m.range.first)
                pos = endIdx
            } else {
                sb.append(html, pos, m.range.last + 1)
                pos = m.range.last + 1
            }
        }
        return sb.toString()
    }
}
