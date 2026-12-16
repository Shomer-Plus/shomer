package org.shomer.android

/**
 * Pure Kotlin App-Level Blocking & Google Search Tab Guard Matcher (ADR-0022).
 *
 * Zero Android framework imports so every rule is 100% unit-tested on JVM in CI.
 */
object AppGuardMatcher {

    /** Anti-Lockout: critical OS / launcher / dialer / Shomer packages are NEVER blocked. */
    val NEVER_BLOCK_PACKAGES: Set<String> = setOf(
        "org.shomer.protection",
        "com.android.settings",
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
    )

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

    /**
     * Detects Google Search URLs targeting blocked tabs (Images, Videos, News, AI Mode)
     * inside browser address bars.
     */
    fun isBlockedGoogleSearchUrl(
        rawUrl: String?,
        blockImages: Boolean,
        blockVideos: Boolean,
        blockNews: Boolean,
        blockAiMode: Boolean,
    ): Boolean {
        val url = rawUrl?.trim()?.lowercase() ?: return false
        if (!url.contains("google.")) return false

        if (blockImages && (url.contains("tbm=isch") || url.contains("udm=2") || url.contains("images.google."))) {
            return true
        }
        if (blockVideos && (url.contains("tbm=vid") || url.contains("udm=7") || url.contains("udm=39"))) {
            return true
        }
        if (blockNews && (url.contains("tbm=nws") || url.contains("news.google."))) {
            return true
        }
        if (blockAiMode && (url.contains("udm=50") || url.contains("gemini.google."))) {
            return true
        }
        return false
    }

    /**
     * Detects selected Google Search tab pills or AI Overview headers inside Chrome / Google App.
     */
    fun isBlockedGoogleTabLabel(
        rawLabel: String?,
        blockImages: Boolean,
        blockVideos: Boolean,
        blockNews: Boolean,
        blockAiMode: Boolean,
    ): Boolean {
        val normalized = rawLabel
            ?.trim()
            ?.lowercase()
            ?.replace(Regex("\\s+"), " ")
            ?: return false
        if (normalized.isEmpty() || normalized.length > 48) return false

        if (blockImages && normalized in IMAGES_TAB_LABELS) return true
        if (blockVideos && normalized in VIDEOS_TAB_LABELS) return true
        if (blockNews && normalized in NEWS_TAB_LABELS) return true
        if (blockAiMode && normalized in AI_MODE_TAB_LABELS) return true
        return false
    }

    fun friendlyAppName(packageName: String, isHe: Boolean): String = when (packageName.lowercase()) {
        "com.google.android.youtube",
        "com.google.android.apps.youtube.kids",
        "com.google.android.apps.youtube.music",
        "app.revanced.android.youtube" -> if (isHe) "YouTube" else "YouTube"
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
        else -> if (isHe) "אפליקציה זו" else "This app"
    }
}
