package org.shomer.android

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import org.shomer.protection.BlockedAppActivity
import org.shomer.protection.ShomerPrefs

/**
 * Shomer+ Unified App-Level Guard, Google Tab/Shopping/Sponsored Guard & WhatsApp Channel Guard
 * (ADR-0014 / ADR-0022 / ADR-0023).
 */
class ChannelGuardService : AccessibilityService() {

    @Volatile
    private var lastInterceptElapsedMs: Long = 0L

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = event?.packageName?.toString() ?: return
        val prefs = ShomerPrefs(this)
        if (!prefs.isPaired) return

        // 1. Instant App-Level Blocking (YouTube, TikTok, Instagram, Chrome, AI apps, etc.)
        if (AppGuardMatcher.shouldBlockAppPackage(pkg, prefs.blockedAppPackages)) {
            val now = SystemClock.elapsedRealtime()
            if (now - lastInterceptElapsedMs > 850L) {
                lastInterceptElapsedMs = now
                prefs.incrementBlockedCount()
                performGlobalAction(GLOBAL_ACTION_HOME)
                try {
                    val intent = Intent(this, BlockedAppActivity::class.java).apply {
                        putExtra(BlockedAppActivity.EXTRA_BLOCKED_PACKAGE, pkg)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                }
            }
            return
        }

        // 2. Browser Guard: Google Tabs (Images/Videos/News/AI/Shopping), Ad-Click Redirects & Sponsored Clicks
        if (AppGuardMatcher.isBrowserOrSearchApp(pkg)) {
            val blockImages = prefs.blockGoogleImages || prefs.policyLevel.equals("kosher", true) || prefs.policyLevel.equals("strict", true)
            val blockVideos = prefs.blockGoogleVideos
            val blockNews = prefs.blockGoogleNews
            val blockAiMode = prefs.blockGoogleAiMode
            val blockShopping = prefs.blockGoogleShopping
            val blockAds = prefs.enforceSafeSearch || !prefs.policyLevel.equals("custom", true)

            // 2a. High-precision Sponsored card click interception (zero false positives on organic search)
            if (blockAds && event.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED) {
                val source = event.source
                if (source != null) {
                    try {
                        if (!source.isEditable && !AppGuardMatcher.isUrlBarViewId(source.viewIdResourceName)) {
                            if (isInsideSponsoredCard(source)) {
                                triggerBackWithDebounce(prefs)
                                return
                            }
                        }
                    } finally {
                        safeRecycle(source)
                    }
                }
            }

            // 2b. URL Bar & Selected Google Tab Pill Inspection
            if (blockImages || blockVideos || blockNews || blockAiMode || blockShopping || blockAds) {
                val root = rootInActiveWindow ?: return
                try {
                    if (containsBlockedBrowserState(root, blockImages, blockVideos, blockNews, blockAiMode, blockShopping, blockAds)) {
                        triggerBackWithDebounce(prefs)
                    }
                } finally {
                    safeRecycle(root)
                }
            }
            return
        }

        // 3. WhatsApp Channel Guard
        if (pkg == "com.whatsapp" || pkg == "com.whatsapp.w4b") {
            if (!prefs.blockWhatsAppChannels) return
            val blockedLabels = prefs.channelGuardLabels
            val root = rootInActiveWindow ?: return
            try {
                if (containsBlockedChannelUi(root, blockedLabels)) {
                    performGlobalAction(GLOBAL_ACTION_BACK)
                }
            } finally {
                safeRecycle(root)
            }
        }
    }

    private fun triggerBackWithDebounce(prefs: ShomerPrefs) {
        val now = SystemClock.elapsedRealtime()
        if (now - lastInterceptElapsedMs > 700L) {
            lastInterceptElapsedMs = now
            prefs.incrementBlockedCount()
            performGlobalAction(GLOBAL_ACTION_BACK)
        }
    }

    /**
     * Walks up at most 3 small ancestor containers (childCount <= 12) from a clicked node
     * to check if a direct child carries an exact "ממומן" / "Sponsored" badge.
     */
    private fun isInsideSponsoredCard(clicked: AccessibilityNodeInfo): Boolean {
        if (AppGuardMatcher.isSponsoredBadgeLabel(clicked.text?.toString()) ||
            AppGuardMatcher.isSponsoredBadgeLabel(clicked.contentDescription?.toString())
        ) {
            return true
        }
        var current = clicked.parent
        var depth = 0
        while (current != null && depth < 3) {
            val childCount = current.childCount
            if (childCount in 1..12) {
                for (i in 0 until childCount) {
                    val child = current.getChild(i) ?: continue
                    try {
                        if (AppGuardMatcher.isSponsoredBadgeLabel(child.text?.toString()) ||
                            AppGuardMatcher.isSponsoredBadgeLabel(child.contentDescription?.toString())
                        ) {
                            safeRecycle(current)
                            return true
                        }
                    } finally {
                        safeRecycle(child)
                    }
                }
            } else {
                safeRecycle(current)
                return false
            }
            val nextParent = current.parent
            safeRecycle(current)
            current = nextParent
            depth++
        }
        if (current != null) safeRecycle(current)
        return false
    }

    private fun containsBlockedBrowserState(
        node: AccessibilityNodeInfo,
        blockImages: Boolean,
        blockVideos: Boolean,
        blockNews: Boolean,
        blockAiMode: Boolean,
        blockShopping: Boolean,
        blockAds: Boolean,
    ): Boolean {
        val text = node.text?.toString()
        val desc = node.contentDescription?.toString()
        val viewId = node.viewIdResourceName ?: ""

        // 1. Address bar / URL inspection (never interrupt mid-typing when URL bar is focused)
        val isUrlNode = AppGuardMatcher.isUrlBarViewId(viewId)
        if ((isUrlNode && !node.isFocused) || (!node.isEditable && text != null && (text.startsWith("http://") || text.startsWith("https://")))) {
            if (blockAds && AppGuardMatcher.isBlockedAdRedirectUrl(text)) {
                return true
            }
            if (AppGuardMatcher.isBlockedGoogleSearchUrl(text, blockImages, blockVideos, blockNews, blockAiMode, blockShopping)) {
                return true
            }
        } else if (text != null && text.contains("google.") && !node.isEditable) {
            if (AppGuardMatcher.isBlockedGoogleSearchUrl(text, blockImages, blockVideos, blockNews, blockAiMode, blockShopping)) {
                return true
            }
        }

        // 2. Selected Google Search tab pills (including Chromium ", selected" / ", נבחר" descriptions)
        val descIndicatesSelected = desc != null && (desc.endsWith(", selected", ignoreCase = true) || desc.endsWith(", נבחר"))
        if (node.isSelected || node.isFocused || descIndicatesSelected) {
            if (AppGuardMatcher.isBlockedGoogleTabLabel(text, blockImages, blockVideos, blockNews, blockAiMode, blockShopping) ||
                AppGuardMatcher.isBlockedGoogleTabLabel(desc, blockImages, blockVideos, blockNews, blockAiMode, blockShopping)
            ) {
                return true
            }
        }

        val count = node.childCount
        for (i in 0 until count) {
            val child = node.getChild(i) ?: continue
            try {
                if (containsBlockedBrowserState(child, blockImages, blockVideos, blockNews, blockAiMode, blockShopping, blockAds)) {
                    return true
                }
            } finally {
                safeRecycle(child)
            }
        }
        return false
    }

    private fun containsBlockedChannelUi(
        node: AccessibilityNodeInfo,
        blockedLabels: Set<String>,
    ): Boolean {
        val text = node.text?.toString()
        val desc = node.contentDescription?.toString()

        if (node.isSelected || node.isFocused) {
            if (ChannelGuardMatcher.isBlockedTabLabel(text, blockedLabels) ||
                ChannelGuardMatcher.isBlockedTabLabel(desc, blockedLabels)
            ) {
                return true
            }
        }

        if (ChannelGuardMatcher.isChannelDirectoryHeader(text) ||
            ChannelGuardMatcher.isChannelDirectoryHeader(desc)
        ) {
            return true
        }

        val count = node.childCount
        for (i in 0 until count) {
            val child = node.getChild(i) ?: continue
            try {
                if (containsBlockedChannelUi(child, blockedLabels)) return true
            } finally {
                safeRecycle(child)
            }
        }
        return false
    }

    @Suppress("DEPRECATION")
    private fun safeRecycle(node: AccessibilityNodeInfo) {
        try {
            node.recycle()
        } catch (_: Exception) {
        }
    }

    override fun onInterrupt() {}
}
