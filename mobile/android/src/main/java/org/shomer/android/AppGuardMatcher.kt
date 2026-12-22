package org.shomer.android

/**
 * Pure Kotlin App-Level Blocking, Google Tab Guard & Sponsored/Ad-Click Matcher (ADR-0022 / ADR-0023).
 *
 * Zero Android framework imports so every rule is 100% unit-tested on JVM in CI.
 */
object AppGuardMatcher {

    /** Anti-Lockout: critical OS / launcher / dialer / Settings / Shomer packages are NEVER hard-blocked. */
    val NEVER_BLOCK_PACKAGES: Set<String> = setOf(
        "org.shomer.protection",
        "com.android.settings",
        "com.samsung.android.settings",
        "com.miui.securitycenter",
        "com.android.systemui",
        "com.android.phone",
        "com.android.dialer",
        "com.google.android.dialer",
        "com.android.contacts",
        "com.android.launcher",
        "com.android.launcher3",
        "com.miui.home",
        "com.mi.android.globallauncher",
        "com.sec.android.app.launcher",
        "com.google.android.apps.nexuslauncher",
        "com.android.packageinstaller",
        "com.google.android.packageinstaller",
        "com.miui.packageinstaller",
        "com.samsung.android.packageinstaller",
        "com.android.vpndialogs",
    )

    const val YOUTUBE_PACKAGE = "com.google.android.youtube"
    const val NETFLIX_PACKAGE = "com.netflix.mediaclient"
    const val PLAY_STORE_PACKAGE = "com.android.vending"
    val GETAPPS_PACKAGES: Set<String> = setOf("com.xiaomi.mipicks", "com.xiaomi.market", "com.xiaomi.discover")

    /** Official Google Play & OEM App Store packages locked when `hideAppStore` is enabled (ADR-0027). */
    val APP_STORE_PACKAGES: Set<String> = setOf(
        "com.android.vending",
        "com.xiaomi.mipicks",
        "com.xiaomi.market",
        "com.xiaomi.discover",
        "com.sec.android.app.samsungapps",
        "com.huawei.appmarket",
        "com.hihonor.appmarket",
        "com.heytap.market",
        "com.oppo.market",
        "com.oneplus.store",
        "com.vivo.appstore",
        "com.amazon.venezia",
    )

    /** Third-party sideload/APK store packages also locked when `hideAppStore` is enabled. */
    val THIRD_PARTY_APP_STORE_PACKAGES: Set<String> = setOf(
        "org.fdroid.fdroid",
        "com.aurora.store",
        "cm.aptoide.pt",
        "com.apkpure.aegon",
    )

    private val OFFLINE_STRICT_AND_KOSHER_PACKAGES: Set<String> = setOf(
        "com.google.android.googlequicksearchbox",
        "com.google.android.youtube",
        "com.google.android.apps.youtube.kids",
        "com.google.android.apps.youtube.music",
        "app.revanced.android.youtube",
        NETFLIX_PACKAGE,
        "com.zhiliaoapp.musically",
        "com.ss.android.ugc.trill",
        "com.zhiliaoapp.musically.go",
        "com.instagram.android",
        "com.instagram.barcelona",
        "com.instagram.lite",
        "com.facebook.katana",
        "com.facebook.lite",
        "com.snapchat.android",
        "com.twitter.android",
        "com.twitter.android.lite",
        "com.reddit.frontpage",
        "org.telegram.messenger",
        "com.discord",
        "com.pinterest",
        "com.tumblr",
        "video.chat.omegle",
        "com.azarlive.android",
        "cool.monkey.android",
    )

    /**
     * Offline-first fallback package resolver (ADR-0027):
     * Guarantees blocked apps (e.g. YouTube on strict/kosher) and App Stores (`hideAppStore`)
     * remain locked even with ZERO network connectivity before or between server syncs.
     */
    fun defaultOfflineBlockedPackages(
        policyLevel: String?,
        hideAppStore: Boolean,
        hasSyncedServerPackages: Boolean = false,
    ): Set<String> {
        val result = mutableSetOf<String>()
        if (hideAppStore) {
            result.addAll(APP_STORE_PACKAGES)
            result.addAll(THIRD_PARTY_APP_STORE_PACKAGES)
        }
        val level = policyLevel?.trim()?.lowercase() ?: ""
        // ADR-0029: On kosher/strict, ALWAYS keep core social/video/Google-App packages locked
        // even when the server sends a partial custom package list.
        if (level == "kosher" || level == "strict") {
            result.addAll(OFFLINE_STRICT_AND_KOSHER_PACKAGES)
        }
        // ADR-0032 Phase 4 + Gamban Parity: Block built-in VPN browsers (Opera, Tor), third-party VPN
        // bypass apps, AND Israeli/Global gambling & betting apps across kosher, strict, and family tiers.
        if (level == "kosher" || level == "strict" || level == "family") {
            result.addAll(BypassAppFirewallCatalog.HIGH_RISK_BYPASS_PACKAGES)
            result.addAll(GamblingGuardCatalog.EXPLICIT_GAMBLING_PACKAGES)
        }
        return result
    }

    private fun normalizePackages(packages: Collection<String>): Set<String> =
        packages.map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()

    /**
     * "Allow Always Wins" resolver: merges server-synced blocked packages with the offline-first
     * defaults, then SUBTRACTS every explicit parent override (`allowedAppPackages`) and the
     * Anti-Lockout [NEVER_BLOCK_PACKAGES]. An explicitly allowed app (e.g. YouTube / Netflix)
     * is therefore NEVER re-blocked by [defaultOfflineBlockedPackages].
     */
    fun effectiveBlockedPackages(
        syncedBlockedPackages: Collection<String>,
        allowedAppPackages: Collection<String>,
        policyLevel: String?,
        hideAppStore: Boolean,
    ): Set<String> {
        val synced = normalizePackages(syncedBlockedPackages)
        val allowed = normalizePackages(allowedAppPackages)
        val merged = synced + defaultOfflineBlockedPackages(
            policyLevel = policyLevel,
            hideAppStore = hideAppStore,
            hasSyncedServerPackages = synced.isNotEmpty(),
        ).map { it.lowercase() }
        return merged.filter { it !in allowed && it !in NEVER_BLOCK_PACKAGES }.toSet()
    }

    /** Device Owner suspension delta (pure, JVM-tested). */
    data class SuspensionPlan(val toSuspend: Set<String>, val toUnsuspend: Set<String>)

    /**
     * Computes which packages a Device Owner must suspend (greyed-out, unclickable launcher icon)
     * and which it must release: explicitly allowed packages and anything previously suspended
     * that is no longer blocked are always un-suspended. Never suspends [NEVER_BLOCK_PACKAGES].
     */
    fun planPackageSuspension(
        blockedPackages: Collection<String>,
        allowedPackages: Collection<String>,
        previouslySuspended: Collection<String> = emptySet(),
    ): SuspensionPlan {
        val allowed = normalizePackages(allowedPackages)
        val suspend = normalizePackages(blockedPackages)
            .filter { it !in allowed && it !in NEVER_BLOCK_PACKAGES }
            .toSet()
        val release = (allowed + normalizePackages(previouslySuspended)) - suspend
        return SuspensionPlan(toSuspend = suspend, toUnsuspend = release)
    }

    // Declared BEFORE LAUNCHER_LABEL_PACKAGES: object initializers run top-to-bottom.
    private val BIDI_AND_INVISIBLE = Regex("[\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]")
    private val WHITESPACE_RUN = Regex("\\s+")

    /**
     * Human-readable launcher icon labels (Hebrew + English) per package family, used to
     * intercept a launcher click BEFORE the blocked app even starts launching.
     * Labels are matched EXACTLY (after normalization) to avoid false positives.
     */
    private val LAUNCHER_LABEL_PACKAGES: Map<String, Set<String>> = buildMap {
        fun map(packages: Set<String>, vararg labels: String) {
            for (label in labels) put(normalizeLauncherLabel(label) ?: continue, packages)
        }
        map(setOf(YOUTUBE_PACKAGE), "YouTube", "יוטיוב", "יו טיוב")
        map(setOf("app.revanced.android.youtube"), "YouTube ReVanced", "ReVanced")
        map(setOf("com.google.android.apps.youtube.kids"), "YouTube Kids", "יוטיוב קידס")
        map(setOf("com.google.android.apps.youtube.music"), "YouTube Music", "יוטיוב מיוזיק")
        map(setOf(NETFLIX_PACKAGE), "Netflix", "נטפליקס")
        map(setOf(PLAY_STORE_PACKAGE), "Play Store", "Google Play Store", "Google Play", "חנות Play", "חנות Google Play", "חנות פליי")
        map(GETAPPS_PACKAGES, "GetApps", "Get Apps", "Mi Store", "Xiaomi GetApps")
        map(setOf("com.sec.android.app.samsungapps"), "Galaxy Store")
        map(setOf("com.huawei.appmarket"), "AppGallery")
        map(setOf("com.zhiliaoapp.musically", "com.ss.android.ugc.trill", "com.zhiliaoapp.musically.go"), "TikTok", "טיקטוק", "TikTok Lite")
        map(setOf("com.instagram.android", "com.instagram.lite"), "Instagram", "אינסטגרם", "Instagram Lite")
        map(setOf("com.instagram.barcelona"), "Threads")
        map(setOf("com.facebook.katana", "com.facebook.lite"), "Facebook", "פייסבוק", "Facebook Lite")
        map(setOf("com.snapchat.android"), "Snapchat", "סנאפצ'ט", "סנאפצ׳ט")
        map(setOf("com.twitter.android", "com.twitter.android.lite"), "Twitter", "X (Twitter)", "טוויטר")
        map(setOf("com.reddit.frontpage"), "Reddit")
        map(setOf("org.telegram.messenger"), "Telegram", "טלגרם")
        map(setOf("com.discord"), "Discord", "דיסקורד")
        // Gamban-on-Steroids: Israeli + Global gambling & betting launcher labels (HE + EN)
        for ((label, pkgs) in GamblingGuardCatalog.LAUNCHER_LABEL_TO_PACKAGES) {
            normalizeLauncherLabel(label)?.let { put(it, pkgs) }
        }
    }

    /**
     * Normalizes a launcher icon label: strips bidi marks, lowercases, collapses whitespace and
     * drops OEM suffixes ("YouTube, 3 notifications" / "Netflix, App" -> first segment).
     */
    private fun normalizeLauncherLabel(raw: String?): String? {
        val cleaned = raw
            ?.replace(BIDI_AND_INVISIBLE, "")
            ?.substringBefore(',')
            ?.substringBefore('\n')
            ?.trim()
            ?.lowercase()
            ?.replace(WHITESPACE_RUN, " ")
            ?: return null
        if (cleaned.isEmpty() || cleaned.length > 40) return null
        return cleaned
    }

    /**
     * Pure, JVM-tested launcher label matcher: returns the blocked package the clicked launcher
     * icon label (text or contentDescription) refers to, ONLY when that package is present in
     * [effectiveBlockedPackages]; otherwise `null`. Settings / Chrome / WhatsApp never match.
     */
    fun matchBlockedLauncherLabel(label: String?, effectiveBlockedPackages: Set<String>): String? {
        val normalized = normalizeLauncherLabel(label) ?: return null
        val candidates = LAUNCHER_LABEL_PACKAGES[normalized] ?: return null
        val blocked = normalizePackages(effectiveBlockedPackages)
        return candidates.firstOrNull { it in blocked && it !in NEVER_BLOCK_PACKAGES }
    }

    private val KNOWN_LAUNCHER_PACKAGES: Set<String> = setOf(
        "com.miui.home",
        "com.mi.android.globallauncher",
        "com.sec.android.app.launcher",
        "com.google.android.apps.nexuslauncher",
        "com.android.launcher",
        "com.android.launcher3",
    )

    /** Detects home-screen / launcher packages (Pixel, Samsung One UI, MIUI/HyperOS, POCO, Lineage Trebuchet...). */
    fun isLauncherPackage(packageName: String?): Boolean {
        val pkg = packageName?.trim()?.lowercase() ?: return false
        if (pkg.isEmpty()) return false
        if (pkg in KNOWN_LAUNCHER_PACKAGES) return true
        return pkg.contains("launcher") ||
            pkg.contains("trebuchet") ||
            pkg.contains("miui.home") ||
            pkg.contains("poco") ||
            pkg.endsWith(".home") ||
            pkg.contains(".home.")
    }

    val BROWSER_AND_SEARCH_PACKAGES: Set<String> = setOf(
        "com.android.chrome",
        "com.chrome.beta",
        "com.chrome.dev",
        "com.chrome.canary",
        "com.google.android.googlequicksearchbox",
        "com.sec.android.app.sbrowser",
        "com.sec.android.app.sbrowser.beta",
        "com.mi.globalbrowser",
        "com.android.browser",
        "org.mozilla.firefox",
        "org.mozilla.firefox_beta",
        "org.mozilla.fenix",
        "org.mozilla.focus",
        "org.mozilla.klar",
        "com.microsoft.emmx",
        "com.brave.browser",
        "com.opera.browser",
        "com.duckduckgo.mobile.android",
        "com.vivaldi.browser",
        "com.yandex.browser",
        "com.kiwibrowser.browser",
        "com.huawei.browser",
        "com.ecosia.android",
        "mark.via.gp",
        "org.cromite.cromite",
    )

    private val IMAGES_TAB_LABELS = setOf("images", "תמונות")
    private val VIDEOS_TAB_LABELS = setOf("videos", "short videos", "סרטונים", "סרטונים קצרים", "וידאו")
    private val NEWS_TAB_LABELS = setOf("news", "חדשות")
    private val AI_MODE_TAB_LABELS = setOf("ai mode", "מצב ai", "ai overview", "סקירה של ai", "סקירת ai")
    private val SHOPPING_TAB_LABELS = setOf("shopping", "products", "קניות", "מוצרים")

    private val SPONSORED_BADGE_LABELS = setOf(
        "ממומן",
        "מודעה",
        "תוצאה ממומנת",
        "מוצרים ממומנים",
        "sponsored",
        "ad",
        "sponsored result",
        "sponsored products",
    )

    private val AD_REDIRECT_HOST_MARKERS = listOf(
        "googleadservices.com",
        "pagead2.googlesyndication.com",
        "adclick.g.doubleclick.net",
        "googleads.g.doubleclick.net",
        "ad.doubleclick.net",
        "adservice.google.",
    )

    fun shouldBlockAppPackage(packageName: String?, blockedPackages: Set<String>): Boolean {
        val pkg = packageName?.trim()?.lowercase() ?: return false
        if (pkg.isEmpty()) return false
        if (pkg in NEVER_BLOCK_PACKAGES) return false
        return blockedPackages.any { it.trim().lowercase() == pkg }
    }

    /**
     * Gamban-on-Steroids app blocker: checks explicit [blockedPackages] AND (when gambling guard
     * is active for the policy level) zero-day heuristic gambling/betting APKs via
     * [GamblingGuardCatalog.isHeuristicGamblingPackage], while strictly honoring
     * "Allow Always Wins" ([allowedPackages]) and Anti-Lockout ([NEVER_BLOCK_PACKAGES]).
     */
    fun shouldBlockAppPackageWithHeuristics(
        packageName: String?,
        blockedPackages: Set<String>,
        allowedPackages: Set<String>,
        policyLevel: String?,
    ): Boolean {
        val pkg = packageName?.trim()?.lowercase() ?: return false
        if (pkg.isEmpty() || pkg in NEVER_BLOCK_PACKAGES) return false
        val normalizedAllowed = normalizePackages(allowedPackages)
        if (pkg in normalizedAllowed) return false
        if (shouldBlockAppPackage(pkg, blockedPackages)) return true
        val level = policyLevel?.trim()?.lowercase() ?: ""
        val gamblingGuardActive = level == "kosher" || level == "strict" || level == "family"
        // Per-package allowlist (line above) already exempts any specifically allowed app;
        // never disable zero-day gambling heuristics globally because of one allowed package.
        if (gamblingGuardActive && GamblingGuardCatalog.isHeuristicGamblingPackage(pkg)) {
            return true
        }
        return false
    }

    /**
     * Pure, JVM-tested Red-Team debounce gate for app slams:
     * Launcher-click pre-interceptions (`isLauncherClick = true`) NEVER arm the window-slam
     * debounce, so when POCO/HyperOS launches a blocked app 50-150ms after the home-screen tap,
     * the real window-open slam (`isLauncherClick = false`) ALWAYS fires!
     */
    class SlamDebounceGate(private val windowDebounceMs: Long = 120L) {
        private val lastWindowSlamByPkg = HashMap<String, Long>()
        private val lastLauncherTapByPkg = HashMap<String, Long>()

        fun shouldAllowSlam(packageName: String, isLauncherClick: Boolean, nowMs: Long): Boolean {
            val key = packageName.trim().lowercase()
            if (key.isEmpty()) return false
            return if (isLauncherClick) {
                val last = lastLauncherTapByPkg[key] ?: Long.MIN_VALUE
                if (last != Long.MIN_VALUE && nowMs - last < windowDebounceMs) return false
                lastLauncherTapByPkg[key] = nowMs
                true
            } else {
                val last = lastWindowSlamByPkg[key] ?: Long.MIN_VALUE
                if (last != Long.MIN_VALUE && nowMs - last < windowDebounceMs) return false
                lastWindowSlamByPkg[key] = nowMs
                true
            }
        }
    }

    /**
     * Pure helper for split-screen / MIUI floating window / PiP detection: returns the first
     * visible application package in [visibleWindowPackages] that should be blocked.
     */
    fun findFirstBlockedVisibleWindow(
        visibleWindowPackages: Collection<String>,
        blockedPackages: Set<String>,
        allowedPackages: Set<String>,
        policyLevel: String?,
    ): String? {
        for (pkg in visibleWindowPackages) {
            if (shouldBlockAppPackageWithHeuristics(pkg, blockedPackages, allowedPackages, policyLevel)) {
                return pkg.trim().lowercase()
            }
        }
        return null
    }

    fun isBrowserOrSearchApp(packageName: String?): Boolean {
        val pkg = packageName?.trim()?.lowercase() ?: return false
        return pkg in BROWSER_AND_SEARCH_PACKAGES
    }

    fun isUrlBarViewId(viewId: String?): Boolean {
        val id = viewId?.lowercase() ?: return false
        return id.contains("url_bar") ||
            id.contains("url_view") ||
            id.contains("url_edit") ||
            id.contains("url_text") ||
            id.contains("location_bar") ||
            id.contains("omnibox") ||
            id.contains("omnibar") ||
            id.contains("address_bar") ||
            id.contains("url_field") ||
            id.contains("webview_url") ||
            id.contains("browser_url") ||
            id.contains("custom_tab_url") ||
            id.contains("in_app_browser_url")
    }

    private val URL_HOST_CHARS = Regex("^[a-z0-9.-]+$")
    private val YOUTUBE_HOSTS = setOf("youtube.com", "youtu.be", "youtube-nocookie.com")

    /** Parsed browser URL-bar text: lowercase host (no `www.` stripping) + path/query remainder. */
    data class UrlBarTarget(val host: String, val pathAndQuery: String)

    /**
     * Parses the text shown in a browser URL bar ("https://m.youtube.com/shorts/x", "tiktok.com",
     * "www.netflix.com/il") into host + path. Returns `null` for typed search queries (whitespace),
     * non-http schemes (`chrome://`, `about:`), IP-less garbage or text without a dot.
     */
    fun parseUrlBarTarget(rawText: String?): UrlBarTarget? {
        var text = rawText?.replace(BIDI_AND_INVISIBLE, "")?.trim()?.lowercase() ?: return null
        if (text.isEmpty() || text.length > 2048 || text.any { it.isWhitespace() }) return null
        val schemeIdx = text.indexOf("://")
        if (schemeIdx >= 0) {
            val scheme = text.substring(0, schemeIdx)
            if (scheme != "http" && scheme != "https") return null
            text = text.substring(schemeIdx + 3)
        } else if (text.startsWith("about:") || text.startsWith("chrome:") || text.startsWith("file:") ||
            text.startsWith("data:") || text.startsWith("javascript:") || text.startsWith("content:")
        ) {
            return null
        }
        val hostEnd = text.indexOfFirst { it == '/' || it == '?' || it == '#' }
        var authority = if (hostEnd >= 0) text.substring(0, hostEnd) else text
        val rest = if (hostEnd >= 0) text.substring(hostEnd) else ""
        // Only strip userinfo@ when an explicit http(s):// scheme is present so bare emails (noreply@youtube.com in Gmail) return null
        authority = (if (schemeIdx >= 0) authority.substringAfterLast('@') else authority).substringBefore(':').trimEnd('.')
        if (authority.isEmpty() || !authority.contains('.') || !URL_HOST_CHARS.matches(authority)) return null
        if (authority.startsWith('.') || authority.contains("..")) return null
        return UrlBarTarget(host = authority, pathAndQuery = rest)
    }

    private fun longestSuffixMatch(host: String, domains: Set<String>): Int {
        if (domains.isEmpty()) return 0
        if (host in domains) return host.length
        var dot = host.indexOf('.')
        while (dot != -1 && dot < host.length - 1) {
            val suffix = host.substring(dot + 1)
            if (suffix in domains) return suffix.length
            dot = host.indexOf('.', dot + 1)
        }
        return 0
    }

    private fun normalizeDomains(domains: Collection<String>): Set<String> =
        domains.mapNotNull { d ->
            d.trim().trimEnd('.').lowercase().removePrefix("*.").takeIf { it.isNotEmpty() }
        }.toSet()

    /**
     * Gamban-style Browser URL-Bar Domain Guard (zero TLS MITM): returns `true` when the URL-bar
     * text targets a domain in [blockedDomains] (suffix match: `youtube.com` blocks `m.youtube.com`)
     * or a YouTube Shorts path (`/shorts/`) when [blockShorts] is enabled.
     *
     * Allow always wins: hosts in [allowedDomains], [BlocklistSyncManager.SAFETY_MUST_ALLOW]
     * (`dirshu.co.il`, `gov.il`, ...) and [criticalServerHost] are NEVER intercepted, unless a
     * MORE specific sub-domain is explicitly blocked (mirrors `DnsPacketProcessor.shouldBlockDomain`).
     * Google Search tab URLs are handled separately by [isBlockedGoogleSearchUrl].
     */
    fun isBlockedBrowserUrl(
        rawUrl: String?,
        blockedDomains: Collection<String>,
        allowedDomains: Collection<String>,
        blockShorts: Boolean = false,
        criticalServerHost: String = "shomer-plus.onrender.com",
    ): Boolean = BrowserDomainGuard(blockedDomains, allowedDomains, criticalServerHost).isBlocked(rawUrl, blockShorts)

    /**
     * Pre-normalized, reusable form of [isBlockedBrowserUrl] so `ChannelGuardService` does not
     * re-normalize the policy domain sets on every accessibility event.
     */
    class BrowserDomainGuard(
        blockedDomains: Collection<String>,
        allowedDomains: Collection<String>,
        criticalServerHost: String = "shomer-plus.onrender.com",
    ) {
        private val blocked: Set<String> = normalizeDomains(blockedDomains)
        private val allowed: Set<String> = normalizeDomains(allowedDomains) + BlocklistSyncManager.SAFETY_MUST_ALLOW
        private val critical: String = criticalServerHost.trim().trimEnd('.').lowercase()

        val hasBlockedDomains: Boolean
            get() = blocked.isNotEmpty()

        fun isBlocked(rawUrl: String?, blockShorts: Boolean = false): Boolean {
            val target = parseUrlBarTarget(rawUrl) ?: return false
            val host = target.host
            if (critical.isNotEmpty() && (host == critical || host.endsWith(".$critical"))) return false

            // Always enforce YouTube Shorts block even when youtube.com itself is allowed
            if (blockShorts && longestSuffixMatch(host, YOUTUBE_HOSTS) > 0) {
                val path = target.pathAndQuery
                if (path.startsWith("/shorts/") || path == "/shorts" || path.startsWith("/shorts?") || path.startsWith("/shorts#")) {
                    return true
                }
            }

            val allowDepth = longestSuffixMatch(host, allowed)
            val blockDepth = longestSuffixMatch(host, blocked)
            if (blockDepth > 0 && blockDepth > allowDepth) return true
            if (allowDepth > 0) return false
            return false
        }
    }

    private fun hasQueryParam(url: String, key: String, value: String): Boolean {
        val needle = "$key=$value"
        var idx = url.indexOf(needle)
        while (idx >= 0) {
            val prevOk = idx == 0 || url[idx - 1] == '?' || url[idx - 1] == '&' || url[idx - 1] == '#'
            val afterIdx = idx + needle.length
            val nextOk = afterIdx == url.length || url[afterIdx] == '&' || url[afterIdx] == '#' || url[afterIdx] == ' '
            if (prevOk && nextOk) return true
            idx = url.indexOf(needle, idx + 1)
        }
        return false
    }

    /**
     * Detects Google Search URLs targeting blocked tabs (Images, Videos, News, AI Mode, Shopping)
     * inside browser address bars.
     */
    fun isBlockedGoogleSearchUrl(
        rawUrl: String?,
        blockImages: Boolean,
        blockVideos: Boolean,
        blockNews: Boolean,
        blockAiMode: Boolean,
        blockShopping: Boolean = false,
    ): Boolean {
        val url = rawUrl?.trim()?.lowercase() ?: return false
        if (!url.contains("google.")) return false

        if (blockImages && (hasQueryParam(url, "tbm", "isch") || hasQueryParam(url, "udm", "2") || url.contains("images.google.") || url.contains("lens.google.") || url.contains("/imghp"))) {
            return true
        }
        if (blockVideos && (hasQueryParam(url, "tbm", "vid") || hasQueryParam(url, "udm", "7") || hasQueryParam(url, "udm", "39"))) {
            return true
        }
        if (blockNews && (hasQueryParam(url, "tbm", "nws") || hasQueryParam(url, "udm", "12") || hasQueryParam(url, "udm", "18") || url.contains("news.google."))) {
            return true
        }
        if (blockAiMode && (hasQueryParam(url, "udm", "50") || url.contains("gemini.google."))) {
            return true
        }
        if (blockShopping && (hasQueryParam(url, "tbm", "shop") || hasQueryParam(url, "udm", "28") || hasQueryParam(url, "udm", "3") || url.contains("shopping.google.") || url.contains("/shopping/product/"))) {
            return true
        }
        return false
    }

    /**
     * Detects both external ad-click redirect hosts (googleadservices.com, doubleclick.net)
     * AND first-party Google ad-click redirects (/aclk, /pagead/, adurl=).
     * Rejects strings with whitespace to prevent false positives on search queries or body text.
     */
    fun isBlockedAdRedirectUrl(rawUrl: String?): Boolean {
        val url = rawUrl?.trim()?.lowercase() ?: return false
        if (url.isEmpty() || url.any { it.isWhitespace() }) return false
        if (AD_REDIRECT_HOST_MARKERS.any { url.contains(it) }) {
            // Avoid matching an organic Google search query about the ad domain itself
            if (url.contains("/search?")) return false
            return true
        }
        if (url.contains("google.") && !url.contains("/search?")) {
            if (url.contains("/aclk") || url.contains("/pagead/") || url.contains("adurl=")) {
                return true
            }
        }
        return false
    }

    /**
     * Detects selected Google Search tab pills or AI Overview headers inside Chrome / Google App,
     * stripping Chromium selection suffixes (", selected" / ", נבחר").
     */
    fun isBlockedGoogleTabLabel(
        rawLabel: String?,
        blockImages: Boolean,
        blockVideos: Boolean,
        blockNews: Boolean,
        blockAiMode: Boolean,
        blockShopping: Boolean = false,
    ): Boolean {
        val normalized = rawLabel
            ?.trim()
            ?.lowercase()
            ?.replace(Regex("\\s+"), " ")
            ?.removeSuffix(", selected")
            ?.removeSuffix(", נבחר")
            ?.removeSuffix(" selected")
            ?.removeSuffix(" נבחר")
            ?.trim()
            ?: return false
        if (normalized.isEmpty() || normalized.length > 48) return false

        if (blockImages && normalized in IMAGES_TAB_LABELS) return true
        if (blockVideos && normalized in VIDEOS_TAB_LABELS) return true
        if (blockNews && normalized in NEWS_TAB_LABELS) return true
        if (blockAiMode && normalized in AI_MODE_TAB_LABELS) return true
        if (blockShopping && normalized in SHOPPING_TAB_LABELS) return true
        return false
    }

    /**
     * Strict exact-token badge detector for Sponsored SERP cards ("ממומן" / "Sponsored").
     * Never matches arbitrary sentences containing the word.
     */
    fun isSponsoredBadgeLabel(rawText: String?): Boolean {
        val normalized = rawText
            ?.trim()
            ?.lowercase()
            ?.replace(Regex("\\s+"), " ")
            ?.trim('·', '•', ':', '-')
            ?.trim()
            ?: return false
        return normalized in SPONSORED_BADGE_LABELS
    }

    fun friendlyAppName(packageName: String, isHe: Boolean): String = when (packageName.lowercase()) {
        "com.google.android.googlequicksearchbox" -> if (isHe) "אפליקציית Google (יש לגלוש ב-Chrome המסונן)" else "Google App (use filtered Chrome)"
        "com.google.android.youtube",
        "com.google.android.apps.youtube.kids",
        "com.google.android.apps.youtube.music",
        "app.revanced.android.youtube" -> "YouTube"
        NETFLIX_PACKAGE -> if (isHe) "נטפליקס" else "Netflix"
        PLAY_STORE_PACKAGE -> if (isHe) "חנות Google Play" else "Google Play Store"
        "com.xiaomi.mipicks",
        "com.xiaomi.market",
        "com.xiaomi.discover" -> if (isHe) "חנות GetApps" else "GetApps"
        "com.facebook.katana",
        "com.facebook.lite" -> if (isHe) "פייסבוק" else "Facebook"
        "com.snapchat.android" -> "Snapchat"
        "org.telegram.messenger" -> if (isHe) "טלגרם" else "Telegram"
        "com.zhiliaoapp.musically",
        "com.ss.android.ugc.trill",
        "com.zhiliaoapp.musically.go" -> if (isHe) "טיקטוק" else "TikTok"
        "com.instagram.android",
        "com.instagram.barcelona",
        "com.instagram.lite" -> if (isHe) "אינסטגרם" else "Instagram"
        "com.android.chrome",
        "com.chrome.beta",
        "com.chrome.dev",
        "com.chrome.canary",
        "org.mozilla.firefox",
        "com.brave.browser",
        "com.microsoft.emmx",
        "com.opera.browser",
        "com.sec.android.app.sbrowser",
        "com.mi.globalbrowser" -> if (isHe) "הדפדפן" else "Browser"
        "com.openai.chatgpt",
        "com.anthropic.claude",
        "com.google.android.apps.bard",
        "ai.perplexity.app.android",
        "com.microsoft.copilot" -> if (isHe) "אפליקציית AI" else "AI Assistant"
        "com.sec.android.app.samsungapps",
        "com.huawei.appmarket",
        "com.hihonor.appmarket",
        "com.heytap.market",
        "com.amazon.venezia",
        "org.fdroid.fdroid",
        "com.aurora.store",
        "cm.aptoide.pt",
        "com.apkpure.aegon" -> if (isHe) "חנות האפליקציות" else "App Store"
        "il.co.winner",
        "il.co.winner.app",
        "com.winner.app" -> if (isHe) "ווינר (Winner)" else "Winner"
        "il.co.toto",
        "il.co.toto.winner" -> if (isHe) "טוטו (Toto)" else "Toto"
        "com.bet365wrapper.bet365_application",
        "com.bet365.sports",
        "com.bet365.games",
        "com.bet365.casino" -> "Bet365"
        "com.pyrsoftware.pokerstars.net",
        "com.pyrsoftware.pokerstars.com",
        "com.pyrsoftware.pokerstars.uk" -> "PokerStars"
        "com.ggpoker.android",
        "com.nsus.ggpoker" -> "GGPoker / 7XL"
        "org.xbet.client1",
        "com.onexbet.client" -> "1xBet"
        "com.stake.app" -> "Stake"
        "com.polymarket.app" -> "Polymarket"
        else -> if (GamblingGuardCatalog.isHeuristicGamblingPackage(packageName)) {
            if (isHe) "אפליקציית הימורים" else "Betting App"
        } else {
            if (isHe) "אפליקציה זו" else "This App"
        }
    }

    fun friendlyPolicyLevelName(level: String?, isHe: Boolean): String = when (level?.trim()?.lowercase()) {
        "kosher" -> if (isHe) "כשר מלא" else "Kosher"
        "strict" -> if (isHe) "מחמיר (ילדים)" else "Strict"
        "family" -> if (isHe) "משפחה" else "Family"
        "basic" -> if (isHe) "בסיסי" else "Basic"
        "custom" -> if (isHe) "מותאם אישית" else "Custom"
        else -> if (isHe) "הגנת שומר+" else "Shomer+ Protection"
    }
}
