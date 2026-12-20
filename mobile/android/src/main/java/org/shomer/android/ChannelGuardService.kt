package org.shomer.android

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.LinearLayout
import android.widget.TextView
import org.shomer.protection.BlockedAppActivity
import org.shomer.protection.ShomerPrefs

/**
 * Shomer+ Zero-Flash App-Level Guard, Google Tab/Shopping/Sponsored Guard & WhatsApp Channel Guard
 * (ADR-0014 / ADR-0022 / ADR-0023 / ADR-0024).
 *
 * Pre-render flash elimination:
 * - `notificationTimeout="0"` for zero-delay event delivery.
 * - Intercepts clicks on blocked Google Search tabs (Images/Videos/Shopping/News/AI Mode)
 *   AND Sponsored cards ("ממומן" / "Sponsored") directly on `TYPE_VIEW_CLICKED`.
 * - Flashes an instant opaque `TYPE_ACCESSIBILITY_OVERLAY` shield (~260ms) while
 *   `GLOBAL_ACTION_HOME`/`BACK` completes so blocked frames are never visible to the eye.
 */
class ChannelGuardService : AccessibilityService() {

    @Volatile
    private var lastInterceptElapsedMs: Long = 0L

    private val mainHandler = Handler(Looper.getMainLooper())
    private val lastSlamByPackage = HashMap<String, Long>()
    private var activeOverlayView: View? = null
    private val dismissOverlayRunnable = Runnable { removeInstantShieldOverlay() }
    private var cachedDomainGuard: AppGuardMatcher.BrowserDomainGuard? = null
    private var cachedDomainGuardAtMs: Long = 0L

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val pkg: String = event.packageName?.toString()
            ?: (if (event.eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED) activeWindowPackage() else null)
            ?: return
        val prefs = ShomerPrefs(this)
        if (!prefs.isPaired) return

        // 1. Instant Offline + Online App-Level & App Store Blocking (YouTube, Netflix, TikTok, Play Store, etc.)
        //    "Allow Always Wins": explicit parent overrides are subtracted from the effective set.
        val effectiveBlockedPackages = AppGuardMatcher.effectiveBlockedPackages(
            syncedBlockedPackages = prefs.blockedAppPackages,
            allowedAppPackages = prefs.allowedAppPackages,
            policyLevel = prefs.policyLevel,
            hideAppStore = prefs.hideAppStore,
        )

        // 1a. Pre-Launch Launcher Click Interception: block BEFORE the blocked app even starts launching.
        if (event.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED &&
            effectiveBlockedPackages.isNotEmpty() &&
            AppGuardMatcher.isLauncherPackage(pkg)
        ) {
            val matched = matchClickedLauncherLabel(event, effectiveBlockedPackages)
            if (matched != null) {
                slamBlockedApp(prefs, matched)
                return
            }
        }

        // 1b. 0ms Window Interception Fallback (explicit blocked packages + Zero-Day gambling heuristics).
        if (event.eventType != AccessibilityEvent.TYPE_NOTIFICATION_STATE_CHANGED &&
            event.eventType != AccessibilityEvent.TYPE_ANNOUNCEMENT &&
            AppGuardMatcher.shouldBlockAppPackageWithHeuristics(
                packageName = pkg,
                blockedPackages = effectiveBlockedPackages,
                allowedPackages = prefs.allowedAppPackages,
                policyLevel = prefs.policyLevel,
            )
        ) {
            slamBlockedApp(prefs, pkg)
            return
        }

        // 1c. Zero-Lockout Settings Anti-Tamper Guard (ADR-0027: ONLY when locked + explicit Shomer+ tamper screen)
        if (prefs.lockMode != "unlocked" && SettingsTamperGuardMatcher.isMonitoredSystemPackage(pkg)) {
            val root = rootInActiveWindow
            if (root != null) {
                try {
                    val tokens = ArrayList<String>(64)
                    collectVisibleTextTokens(root, tokens, maxTokens = 120)
                    if (SettingsTamperGuardMatcher.shouldBlockSettingsTamper(pkg, prefs.lockMode, tokens)) {
                        triggerBackWithShield(prefs)
                        return
                    }
                } finally {
                    safeRecycle(root)
                }
            }
        }

        // 2. Browser Guard: Google Tabs (Images/Videos/News/AI/Shopping), Ad-Click Redirects & Sponsored Clicks
        if (AppGuardMatcher.isBrowserOrSearchApp(pkg)) {
            val isStrictOrKosher = prefs.policyLevel.equals("kosher", true) || prefs.policyLevel.equals("strict", true)
            val blockImages = prefs.blockGoogleImages || isStrictOrKosher
            val blockVideos = prefs.blockGoogleVideos || isStrictOrKosher
            val blockNews = prefs.blockGoogleNews || isStrictOrKosher
            val blockAiMode = prefs.blockGoogleAiMode || isStrictOrKosher
            val blockShopping = prefs.blockGoogleShopping || isStrictOrKosher
            val blockAds = prefs.enforceSafeSearch || !prefs.policyLevel.equals("custom", true)
            // Gamban-style URL-Bar Domain Guard: blocked domains + YouTube Shorts, ZERO TLS MITM.
            val domainGuard = browserDomainGuard(prefs)
            val blockShorts = !prefs.policyLevel.equals("custom", true) || prefs.blockGoogleVideos
            val domainGuardActive = domainGuard.hasBlockedDomains || blockShorts
            val urlBarBlocked: (String?) -> Boolean = { url ->
                domainGuardActive && domainGuard.isBlocked(url, blockShorts)
            }

            // 2a. Zero-Flash Click Interception: BOTH blocked Google Tab Pills AND Sponsored Cards!
            if (event.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED) {
                val source = event.source
                if (source != null) {
                    try {
                        if (!source.isEditable && !AppGuardMatcher.isUrlBarViewId(source.viewIdResourceName)) {
                            if (isClickedBlockedTabPill(source, blockImages, blockVideos, blockNews, blockAiMode, blockShopping)) {
                                triggerBackWithShield(prefs)
                                return
                            }
                            if (blockAds && isInsideSponsoredCard(source)) {
                                triggerBackWithShield(prefs)
                                return
                            }
                        }
                    } finally {
                        safeRecycle(source)
                    }
                }
            }

            // 2b. URL Bar (blocked domains / Shorts / Google tabs) & Selected Google Tab Pill Inspection
            if (domainGuardActive || blockImages || blockVideos || blockNews || blockAiMode || blockShopping || blockAds) {
                val root = rootInActiveWindow ?: return
                try {
                    if (containsBlockedBrowserState(root, blockImages, blockVideos, blockNews, blockAiMode, blockShopping, blockAds, urlBarBlocked)) {
                        triggerBackWithShield(prefs)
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
                    flashInstantShieldOverlay(prefs.isHebrew)
                    performGlobalAction(GLOBAL_ACTION_BACK)
                }
            } finally {
                safeRecycle(root)
            }
        }
    }

    /** Policy domain sets pre-normalized once and refreshed at most every [DOMAIN_GUARD_REFRESH_MS]. */
    private fun browserDomainGuard(prefs: ShomerPrefs): AppGuardMatcher.BrowserDomainGuard {
        val now = SystemClock.elapsedRealtime()
        val cached = cachedDomainGuard
        if (cached != null && now - cachedDomainGuardAtMs < DOMAIN_GUARD_REFRESH_MS) return cached
        val criticalHost = try {
            java.net.URI(prefs.serverUrl.trim()).host?.lowercase()
        } catch (_: Exception) {
            null
        } ?: "shomer-plus.onrender.com"
        val level = prefs.policyLevel.trim().lowercase()
        val offlineGambling = if (level == "kosher" || level == "strict" || level == "family") {
            GamblingGuardCatalog.OFFLINE_GAMBLING_DOMAINS
        } else {
            emptySet()
        }
        val fresh = AppGuardMatcher.BrowserDomainGuard(
            blockedDomains = prefs.blockedDomains + offlineGambling,
            allowedDomains = prefs.allowedDomains,
            criticalServerHost = criticalHost,
        )
        cachedDomainGuard = fresh
        cachedDomainGuardAtMs = now
        return fresh
    }

    /** Package of the currently active window (TYPE_WINDOWS_CHANGED events carry no packageName). */
    private fun activeWindowPackage(): String? {
        val root = try {
            rootInActiveWindow
        } catch (_: Exception) {
            null
        } ?: return null
        return try {
            root.packageName?.toString()
        } finally {
            safeRecycle(root)
        }
    }

    /** Matches the clicked launcher icon (event text / contentDescription / source node / parent) against blocked labels. */
    private fun matchClickedLauncherLabel(event: AccessibilityEvent, blocked: Set<String>): String? {
        for (t in event.text) {
            AppGuardMatcher.matchBlockedLauncherLabel(t?.toString(), blocked)?.let { return it }
        }
        AppGuardMatcher.matchBlockedLauncherLabel(event.contentDescription?.toString(), blocked)?.let { return it }
        val source = try {
            event.source
        } catch (_: Exception) {
            null
        } ?: return null
        try {
            AppGuardMatcher.matchBlockedLauncherLabel(source.text?.toString(), blocked)?.let { return it }
            AppGuardMatcher.matchBlockedLauncherLabel(source.contentDescription?.toString(), blocked)?.let { return it }
            val parent = source.parent ?: return null
            try {
                AppGuardMatcher.matchBlockedLauncherLabel(parent.text?.toString(), blocked)?.let { return it }
                AppGuardMatcher.matchBlockedLauncherLabel(parent.contentDescription?.toString(), blocked)?.let { return it }
            } finally {
                safeRecycle(parent)
            }
        } finally {
            safeRecycle(source)
        }
        return null
    }

    /**
     * Zero-Open slam: opaque full-screen Shomer+ shield + GLOBAL_ACTION_HOME + BlockedAppActivity,
     * debounced per package (200ms) so the blocked app never gets a chance to render its
     * splash / login / update screen.
     */
    private fun slamBlockedApp(prefs: ShomerPrefs, blockedPkg: String) {
        val key = blockedPkg.lowercase()
        val now = SystemClock.elapsedRealtime()
        val last = lastSlamByPackage[key] ?: 0L
        if (now - last < PER_PACKAGE_DEBOUNCE_MS) return
        lastSlamByPackage[key] = now
        lastInterceptElapsedMs = now
        prefs.incrementBlockedCount()
        flashInstantShieldOverlay(prefs.isHebrew, APP_BLOCK_SHIELD_MS)
        performGlobalAction(GLOBAL_ACTION_HOME)
        try {
            val intent = Intent(this, BlockedAppActivity::class.java).apply {
                putExtra(BlockedAppActivity.EXTRA_BLOCKED_PACKAGE, blockedPkg)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            startActivity(intent)
        } catch (_: Exception) {
        }
    }

    private fun triggerBackWithShield(prefs: ShomerPrefs) {
        val now = SystemClock.elapsedRealtime()
        if (now - lastInterceptElapsedMs > 220L) {
            lastInterceptElapsedMs = now
            prefs.incrementBlockedCount()
            flashInstantShieldOverlay(prefs.isHebrew)
            performGlobalAction(GLOBAL_ACTION_BACK)
        }
    }

    /**
     * Instantly displays an opaque dark Shomer+ shield overlay using `TYPE_ACCESSIBILITY_OVERLAY`
     * (no extra overlay permission needed for AccessibilityService) for 260ms so blocked frames
     * never flash while `GLOBAL_ACTION_HOME`/`BACK` completes.
     */
    private fun flashInstantShieldOverlay(isHe: Boolean, durationMs: Long = 260L) {
        mainHandler.post {
            try {
                val wm = getSystemService(WINDOW_SERVICE) as? WindowManager ?: return@post
                mainHandler.removeCallbacks(dismissOverlayRunnable)
                if (activeOverlayView == null) {
                    val shieldView = buildShieldView(isHe)
                    if (!addShieldWindow(wm, shieldView, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY) &&
                        Settings.canDrawOverlays(this)
                    ) {
                        // Fallback for OEMs that restrict accessibility overlays (Draw Over Other Apps granted).
                        addShieldWindow(wm, shieldView, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY)
                    }
                }
                mainHandler.postDelayed(dismissOverlayRunnable, durationMs)
            } catch (_: Exception) {
                // Safe no-op if OEM restricts both overlay types
            }
        }
    }

    private fun buildShieldView(isHe: Boolean): View = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        setBackgroundColor(Color.parseColor("#070A0D"))
        addView(
            TextView(this@ChannelGuardService).apply {
                text = if (isHe) "שומר+ · נחסם" else "Shomer+ · Blocked"
                textSize = 18f
                setTextColor(Color.parseColor("#10B981"))
                gravity = Gravity.CENTER
            },
        )
    }

    private fun addShieldWindow(wm: WindowManager, view: View, windowType: Int): Boolean {
        return try {
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                windowType,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.OPAQUE,
            )
            wm.addView(view, params)
            activeOverlayView = view
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun removeInstantShieldOverlay() {
        val view = activeOverlayView ?: return
        activeOverlayView = null
        try {
            val wm = getSystemService(WINDOW_SERVICE) as? WindowManager
            wm?.removeViewImmediate(view)
        } catch (_: Exception) {
        }
    }

    private fun isClickedBlockedTabPill(
        clicked: AccessibilityNodeInfo,
        blockImages: Boolean,
        blockVideos: Boolean,
        blockNews: Boolean,
        blockAiMode: Boolean,
        blockShopping: Boolean,
    ): Boolean {
        if (AppGuardMatcher.isBlockedGoogleTabLabel(clicked.text?.toString(), blockImages, blockVideos, blockNews, blockAiMode, blockShopping) ||
            AppGuardMatcher.isBlockedGoogleTabLabel(clicked.contentDescription?.toString(), blockImages, blockVideos, blockNews, blockAiMode, blockShopping)
        ) {
            return true
        }
        val parent = clicked.parent ?: return false
        return try {
            AppGuardMatcher.isBlockedGoogleTabLabel(parent.text?.toString(), blockImages, blockVideos, blockNews, blockAiMode, blockShopping) ||
                AppGuardMatcher.isBlockedGoogleTabLabel(parent.contentDescription?.toString(), blockImages, blockVideos, blockNews, blockAiMode, blockShopping)
        } finally {
            safeRecycle(parent)
        }
    }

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
        urlBarBlocked: (String?) -> Boolean = { false },
    ): Boolean {
        val text = node.text?.toString()
        val desc = node.contentDescription?.toString()
        val viewId = node.viewIdResourceName ?: ""

        val isUrlNode = AppGuardMatcher.isUrlBarViewId(viewId)
        // Gamban-style domain guard ONLY on the committed (unfocused) URL bar, never on page links,
        // so search results that merely mention youtube.com are not intercepted.
        if (isUrlNode && !node.isFocused && urlBarBlocked(text)) {
            return true
        }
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
                if (containsBlockedBrowserState(child, blockImages, blockVideos, blockNews, blockAiMode, blockShopping, blockAds, urlBarBlocked)) {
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

    private fun collectVisibleTextTokens(
        node: AccessibilityNodeInfo,
        out: MutableList<String>,
        maxTokens: Int,
    ) {
        if (out.size >= maxTokens) return
        node.text?.toString()?.takeIf { it.isNotBlank() }?.let { out.add(it) }
        if (out.size >= maxTokens) return
        node.contentDescription?.toString()?.takeIf { it.isNotBlank() }?.let { out.add(it) }
        val count = node.childCount
        for (i in 0 until count) {
            if (out.size >= maxTokens) return
            val child = node.getChild(i) ?: continue
            try {
                collectVisibleTextTokens(child, out, maxTokens)
            } finally {
                safeRecycle(child)
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun safeRecycle(node: AccessibilityNodeInfo) {
        try {
            node.recycle()
        } catch (_: Exception) {
        }
    }

    override fun onDestroy() {
        mainHandler.removeCallbacks(dismissOverlayRunnable)
        removeInstantShieldOverlay()
        super.onDestroy()
    }

    override fun onInterrupt() {}

    private companion object {
        const val PER_PACKAGE_DEBOUNCE_MS = 200L
        const val APP_BLOCK_SHIELD_MS = 650L
        const val DOMAIN_GUARD_REFRESH_MS = 3_000L
    }
}
