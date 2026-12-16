package org.shomer.android

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import org.shomer.protection.BlockedAppActivity
import org.shomer.protection.ShomerPrefs

/**
 * Shomer+ Unified App-Level Guard, Google Tab Guard & WhatsApp Channel Guard (ADR-0014 / ADR-0022).
 *
 * 1. Instant App-Level Blocking: when the user opens a blocked app (YouTube, TikTok, Chrome,
 *    ChatGPT, etc.), immediately intercepts via `GLOBAL_ACTION_HOME` + launches `BlockedAppActivity`
 *    so zero frames of the blocked app appear.
 * 2. Google Search Tab Guard: blocks Images, Videos, News, and AI Mode tabs/URLs inside Chrome
 *    and Google App according to policy.
 * 3. WhatsApp Channel Guard: blocks the Updates / Channels tab inside WhatsApp.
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
                    // Fallback: GLOBAL_ACTION_HOME already ejected the blocked app
                }
            }
            return
        }

        // 2. Google Search Tab Guard (Images / Videos / News / AI Mode inside Chrome & Google App)
        if (AppGuardMatcher.isBrowserOrSearchApp(pkg)) {
            val blockImages = prefs.blockGoogleImages || prefs.policyLevel.equals("kosher", true) || prefs.policyLevel.equals("strict", true)
            val blockVideos = prefs.blockGoogleVideos
            val blockNews = prefs.blockGoogleNews
            val blockAiMode = prefs.blockGoogleAiMode

            if (blockImages || blockVideos || blockNews || blockAiMode) {
                val root = rootInActiveWindow ?: return
                try {
                    if (containsBlockedGoogleTabOrUrl(root, blockImages, blockVideos, blockNews, blockAiMode)) {
                        val now = SystemClock.elapsedRealtime()
                        if (now - lastInterceptElapsedMs > 700L) {
                            lastInterceptElapsedMs = now
                            prefs.incrementBlockedCount()
                            performGlobalAction(GLOBAL_ACTION_BACK)
                        }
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

    private fun containsBlockedGoogleTabOrUrl(
        node: AccessibilityNodeInfo,
        blockImages: Boolean,
        blockVideos: Boolean,
        blockNews: Boolean,
        blockAiMode: Boolean,
    ): Boolean {
        val text = node.text?.toString()
        val desc = node.contentDescription?.toString()
        val viewId = node.viewIdResourceName ?: ""

        // Check browser address bar URL (e.g., udm=2, tbm=isch, tbm=vid, udm=7, udm=50, tbm=nws)
        if (viewId.contains("url_bar") || viewId.contains("location_bar") || (text != null && text.contains("google."))) {
            if (AppGuardMatcher.isBlockedGoogleSearchUrl(text, blockImages, blockVideos, blockNews, blockAiMode)) {
                return true
            }
        }

        // Check selected Google Search tab pills (Images / Videos / News / AI Mode)
        if (node.isSelected || node.isFocused) {
            if (AppGuardMatcher.isBlockedGoogleTabLabel(text, blockImages, blockVideos, blockNews, blockAiMode) ||
                AppGuardMatcher.isBlockedGoogleTabLabel(desc, blockImages, blockVideos, blockNews, blockAiMode)
            ) {
                return true
            }
        }

        val count = node.childCount
        for (i in 0 until count) {
            val child = node.getChild(i) ?: continue
            try {
                if (containsBlockedGoogleTabOrUrl(child, blockImages, blockVideos, blockNews, blockAiMode)) {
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
