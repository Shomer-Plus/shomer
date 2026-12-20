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
        // ADR-0032 Phase 4: Block built-in VPN browsers (Opera, Tor) & third-party VPN bypass apps
        // across kosher, strict, and family tiers so children cannot circumvent local filtering.
        if (level == "kosher" || level == "strict" || level == "family") {
            result.addAll(BypassAppFirewallCatalog.HIGH_RISK_BYPASS_PACKAGES)
        }
        return result
    }

    val BROWSER_AND_SEARCH_PACKAGES: Set<String> = setOf(
        "com.android.chrome",
        "com.chrome.beta",
        "com.chrome.dev",
        "com.chrome.canary",
        "com.google.android.googlequicksearchbox",
        "com.sec.android.app.sbrowser",
        "com.mi.globalbrowser",
        "org.mozilla.firefox",
        "com.microsoft.emmx",
        "com.brave.browser",
        "com.opera.browser",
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

    fun isBrowserOrSearchApp(packageName: String?): Boolean {
        val pkg = packageName?.trim()?.lowercase() ?: return false
        return pkg in BROWSER_AND_SEARCH_PACKAGES
    }

    fun isUrlBarViewId(viewId: String?): Boolean {
        val id = viewId?.lowercase() ?: return false
        return id.contains("url_bar") ||
            id.contains("location_bar") ||
            id.contains("omnibox") ||
            id.contains("address_bar") ||
            id.contains("url_field")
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

        if (blockImages && (hasQueryParam(url, "tbm", "isch") || hasQueryParam(url, "udm", "2") || url.contains("images.google."))) {
            return true
        }
        if (blockVideos && (hasQueryParam(url, "tbm", "vid") || hasQueryParam(url, "udm", "7") || hasQueryParam(url, "udm", "39"))) {
            return true
        }
        if (blockNews && (hasQueryParam(url, "tbm", "nws") || url.contains("news.google."))) {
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
        "com.android.vending",
        "com.xiaomi.mipicks",
        "com.xiaomi.market",
        "com.sec.android.app.samsungapps",
        "com.huawei.appmarket",
        "com.hihonor.appmarket",
        "com.heytap.market",
        "com.amazon.venezia",
        "org.fdroid.fdroid",
        "com.aurora.store",
        "cm.aptoide.pt",
        "com.apkpure.aegon" -> if (isHe) "חנות האפליקציות" else "App Store"
        else -> if (isHe) "אפליקציה זו" else "This app"
    }
}
