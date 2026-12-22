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
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import org.shomer.protection.BlockedAppActivity
import org.shomer.protection.MainActivity
import org.shomer.protection.ShomerBlockScreenView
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
    private val slamGate = AppGuardMatcher.SlamDebounceGate(PER_PACKAGE_DEBOUNCE_MS)
    private var activeOverlayView: View? = null
    private var activeBlockedPackage: String? = null
    private val dismissOverlayRunnable = Runnable { maybeDismissShieldOverlay() }
    private val delayedHomeRunnable = Runnable { performGlobalAction(GLOBAL_ACTION_HOME) }
    private var cachedDomainGuard: AppGuardMatcher.BrowserDomainGuard? = null
    private var cachedDomainGuardAtMs: Long = 0L
    private var lastSeenPolicyEpoch: Long = 0L
    private var cachedEffectiveBlockedPackages: Set<String> = emptySet()
    private var cachedBlockedEpoch: Long = -1L
    private var lastContentEventPkg: String? = null
    private var lastContentEventAtMs: Long = 0L
    private var lastWindowScanAtMs: Long = 0L

    override fun onServiceConnected() {
        super.onServiceConnected()
        isServiceConnected = true
    }

    override fun onUnbind(intent: Intent?): Boolean {
        isServiceConnected = false
        mainHandler.removeCallbacksAndMessages(null)
        removeInstantShieldOverlay()
        return super.onUnbind(intent)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val pkg: String = event.packageName?.toString()
            ?: (if (event.eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED) activeWindowPackage() else null)
            ?: return
        val prefs = ShomerPrefs(this)
        if (!prefs.isPaired) return

        // 1. Instant Offline + Online App-Level & App Store Blocking (YouTube, Netflix, TikTok, Play Store, etc.)
        //    Cached per policyInvalidationEpoch to prevent per-scroll SharedPreferences churn & ANRs.
        val currentEpoch = policyInvalidationEpoch
        val effectiveBlockedPackages = if (cachedBlockedEpoch == currentEpoch) {
            cachedEffectiveBlockedPackages
        } else {
            val computed = AppGuardMatcher.effectiveBlockedPackages(
                syncedBlockedPackages = prefs.blockedAppPackages,
                allowedAppPackages = prefs.allowedAppPackages,
                policyLevel = prefs.policyLevel,
                hideAppStore = prefs.hideAppStore,
            )
            cachedEffectiveBlockedPackages = computed
            cachedBlockedEpoch = currentEpoch
            computed
        }

        // 1a. Pre-Launch Launcher Click Interception: flash instant curtain BEFORE app starts,
        //     WITHOUT arming the window-slam debounce so the real window launch is NEVER swallowed!
        if (event.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED &&
            effectiveBlockedPackages.isNotEmpty() &&
            AppGuardMatcher.isLauncherPackage(pkg)
        ) {
            val matched = matchClickedLauncherLabel(event, effectiveBlockedPackages)
            if (matched != null) {
                slamBlockedApp(prefs, matched, isLauncherClick = true)
                return
            }
        }

        // 1b. 0ms Window Interception (event package + split-screen / MIUI floating windows / PiP).
        if (event.eventType != AccessibilityEvent.TYPE_NOTIFICATION_STATE_CHANGED &&
            event.eventType != AccessibilityEvent.TYPE_ANNOUNCEMENT
        ) {
            if (AppGuardMatcher.shouldBlockAppPackageWithHeuristics(
                    packageName = pkg,
                    blockedPackages = effectiveBlockedPackages,
                    allowedPackages = prefs.allowedAppPackages,
                    policyLevel = prefs.policyLevel,
                )
            ) {
                slamBlockedApp(prefs, pkg, isLauncherClick = false)
                return
            }
            val nowElapsed = SystemClock.elapsedRealtime()
            val shouldScanAllWindows =
                event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ||
                    event.eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED ||
                    (nowElapsed - lastWindowScanAtMs) >= 450L
            if (shouldScanAllWindows) {
                lastWindowScanAtMs = nowElapsed
                val floatingBlocked = findBlockedInInteractiveWindows(
                    blockedPackages = effectiveBlockedPackages,
                    allowedPackages = prefs.allowedAppPackages,
                    policyLevel = prefs.policyLevel,
                )
                if (floatingBlocked != null) {
                    slamBlockedApp(prefs, floatingBlocked, isLauncherClick = false)
                    return
                }
            }
        }

        // Throttle high-frequency scroll TYPE_WINDOW_CONTENT_CHANGED events to prevent Accessibility ANRs
        if (event.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
            val nowMs = SystemClock.elapsedRealtime()
            if (pkg == lastContentEventPkg && (nowMs - lastContentEventAtMs) < 160L) {
                return
            }
            lastContentEventPkg = pkg
            lastContentEventAtMs = nowMs
        }

        // 1c. Zero-Lockout Settings Anti-Tamper Guard (ADR-0027: ONLY when locked + explicit Shomer+ tamper screen)
        if (prefs.lockMode != "unlocked" && SettingsTamperGuardMatcher.isMonitoredSystemPackage(pkg)) {
            val root = rootInActiveWindow
            if (root != null) {
                try {
                    val tokens = ArrayList<String>(64)
                    collectVisibleTextTokens(root, tokens, maxTokens = 160)
                    if (SettingsTamperGuardMatcher.shouldBlockSettingsTamper(pkg, prefs.lockMode, tokens)) {
                        flashInstantShieldOverlay(prefs.isHebrew)
                        performGlobalAction(GLOBAL_ACTION_HOME)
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
            val blockVideos = prefs.blockGoogleVideos
            val blockNews = prefs.blockGoogleNews
            val blockAiMode = prefs.blockGoogleAiMode
            val blockShopping = prefs.blockGoogleShopping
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
            if (prefs.blockWhatsAppChannels) {
                val blockedLabels = prefs.channelGuardLabels
                val root = rootInActiveWindow
                if (root != null) {
                    try {
                        if (containsBlockedChannelUi(root, blockedLabels)) {
                            flashInstantShieldOverlay(prefs.isHebrew)
                            performGlobalAction(GLOBAL_ACTION_BACK)
                            return
                        }
                    } finally {
                        safeRecycle(root)
                    }
                }
            }
        }

        // 4. In-App WebView URL Guard (Telegram, WhatsApp, Gmail, LinkedIn embedded browsers):
        //    Strictly gated on an active `android.webkit.WebView` node so chat messages NEVER false-positive!
        val domainGuard = browserDomainGuard(prefs)
        val blockShorts = !prefs.policyLevel.equals("custom", true) || prefs.blockGoogleVideos
        if (domainGuard.hasBlockedDomains || blockShorts || prefs.blockGoogleImages) {
            val root = rootInActiveWindow ?: return
            try {
                if (containsBlockedInAppWebViewUrl(root, domainGuard, blockShorts, prefs.blockGoogleImages)) {
                    triggerBackWithShield(prefs)
                }
            } finally {
                safeRecycle(root)
            }
        }
    }

    /**
     * Inspects an in-app browser toolbar URL ONLY when an `android.webkit.WebView` is present in the window.
     * Rejects editable inputs and normal chat messages (via `parseUrlBarTarget` whitespace/format check).
     */
    private fun containsBlockedInAppWebViewUrl(
        root: AccessibilityNodeInfo,
        domainGuard: AppGuardMatcher.BrowserDomainGuard,
        blockShorts: Boolean,
        blockImages: Boolean,
    ): Boolean {
        var hasWebView = false
        val candidateUrls = ArrayList<String>(4)
        val stack = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
        stack.add(root to 0)
        var visited = 0
        try {
            while (stack.isNotEmpty() && visited < 180) {
                val (node, depth) = stack.removeLast()
                visited++
                try {
                    val cls = node.className?.toString() ?: ""
                    if (cls == "android.webkit.WebView") {
                        hasWebView = true
                        // Do NOT descend into HTML DOM children — keeps budget for Toolbar URL inspection!
                    } else {
                        if (!node.isEditable && !node.isFocused) {
                            val viewId = node.viewIdResourceName?.lowercase() ?: ""
                            if (AppGuardMatcher.isUrlBarViewId(viewId) ||
                                viewId.contains("toolbar") ||
                                viewId.contains("subtitle")
                            ) {
                                val txt = node.text?.toString()?.trim()
                                if (!txt.isNullOrEmpty() && txt.length <= 240 && AppGuardMatcher.parseUrlBarTarget(txt) != null) {
                                    candidateUrls.add(txt)
                                }
                            }
                        }
                        if (depth < 18) {
                            val count = node.childCount
                            for (i in 0 until count) {
                                val child = node.getChild(i) ?: continue
                                stack.add(child to (depth + 1))
                            }
                        }
                    }
                } finally {
                    if (node !== root) safeRecycle(node)
                }
            }
        } finally {
            while (stack.isNotEmpty()) {
                val (rem, _) = stack.removeLast()
                if (rem !== root) safeRecycle(rem)
            }
        }
        if (!hasWebView || candidateUrls.isEmpty()) return false
        return candidateUrls.any { url ->
            domainGuard.isBlocked(url, blockShorts) ||
                AppGuardMatcher.isBlockedGoogleSearchUrl(
                    rawUrl = url,
                    blockImages = blockImages,
                    blockVideos = blockShorts,
                    blockNews = false,
                    blockAiMode = false,
                    blockShopping = false,
                )
        }
    }

    /** Policy domain sets pre-normalized once and invalidated immediately on sync. */
    private fun browserDomainGuard(prefs: ShomerPrefs): AppGuardMatcher.BrowserDomainGuard {
        val now = SystemClock.elapsedRealtime()
        val epoch = policyInvalidationEpoch
        val cached = cachedDomainGuard
        if (cached != null && epoch == lastSeenPolicyEpoch && now - cachedDomainGuardAtMs < DOMAIN_GUARD_REFRESH_MS) {
            return cached
        }
        lastSeenPolicyEpoch = epoch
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

    /** Scans all visible application windows (catches MIUI floating windows, split-screen & PiP). */
    private fun findBlockedInInteractiveWindows(
        blockedPackages: Set<String>,
        allowedPackages: Set<String>,
        policyLevel: String?,
    ): String? {
        val winList = try {
            windows
        } catch (_: Exception) {
            return null
        } ?: return null
        val visiblePkgs = ArrayList<String>(winList.size)
        for (w in winList) {
            if (w.type != AccessibilityWindowInfo.TYPE_APPLICATION) continue
            val root = try {
                w.root
            } catch (_: Exception) {
                null
            } ?: continue
            try {
                root.packageName?.toString()?.let { visiblePkgs.add(it) }
            } finally {
                safeRecycle(root)
            }
        }
        return AppGuardMatcher.findFirstBlockedVisibleWindow(
            visibleWindowPackages = visiblePkgs,
            blockedPackages = blockedPackages,
            allowedPackages = allowedPackages,
            policyLevel = policyLevel,
        )
    }

    /**
     * Zero-Bypass App Slam (Mindful / Gamban HyperOS-Proof Pattern):
     * 1. Interactive full-screen `TYPE_ACCESSIBILITY_OVERLAY` curtain (eats ALL touches & Back key;
     *    NEVER blocked by Android 14/15 BAL or Xiaomi HyperOS "background pop-up" restrictions).
     * 2. Multi-wave `GLOBAL_ACTION_HOME` at 0ms, +180ms, and +450ms so slow-launching apps
     *    (TikTok, Instagram, YouTube) are kicked back to Home even after launch animations.
     * 3. Launcher clicks (`isLauncherClick = true`) NEVER arm the window-slam debounce!
     */
    private fun slamBlockedApp(prefs: ShomerPrefs, blockedPkg: String, isLauncherClick: Boolean) {
        val now = SystemClock.elapsedRealtime()
        if (!slamGate.shouldAllowSlam(blockedPkg, isLauncherClick, now)) return
        lastInterceptElapsedMs = now
        activeBlockedPackage = blockedPkg.lowercase()
        prefs.incrementBlockedCount()
        showBlockingCurtainOverlay(isHe = prefs.isHebrew, blockedPkg = blockedPkg, interactive = true, durationMs = APP_BLOCK_SHIELD_MS)
        if (!isLauncherClick) {
            mainHandler.removeCallbacks(delayedHomeRunnable)
            performGlobalAction(GLOBAL_ACTION_HOME)
            mainHandler.postDelayed(delayedHomeRunnable, 180L)
            mainHandler.postDelayed(delayedHomeRunnable, 450L)
        }
        try {
            val intent = Intent(this, BlockedAppActivity::class.java).apply {
                putExtra(BlockedAppActivity.EXTRA_BLOCKED_PACKAGE, blockedPkg)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            startActivity(intent)
        } catch (_: Exception) {
            // Safe: our interactive TYPE_ACCESSIBILITY_OVERLAY curtain already covers the screen even when HyperOS blocks BAL!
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

    private fun flashInstantShieldOverlay(isHe: Boolean, durationMs: Long = 260L) {
        showBlockingCurtainOverlay(isHe = isHe, blockedPkg = null, interactive = false, durationMs = durationMs)
    }

    /**
     * Displays an opaque full-screen Shomer+ curtain via `TYPE_ACCESSIBILITY_OVERLAY` (or
     * `TYPE_APPLICATION_OVERLAY` fallback). When [interactive] is true (app block), the curtain
     * intercepts ALL touches and Back key so the blocked app behind it is 100% unusable even if
     * HyperOS blocks `BlockedAppActivity`.
     */
    private fun showBlockingCurtainOverlay(
        isHe: Boolean,
        blockedPkg: String?,
        interactive: Boolean,
        durationMs: Long,
    ) {
        mainHandler.post {
            try {
                val wm = getSystemService(WINDOW_SERVICE) as? WindowManager ?: return@post
                mainHandler.removeCallbacks(dismissOverlayRunnable)
                if (activeOverlayView != null) {
                    removeInstantShieldOverlay()
                }
                val shieldView = buildShieldView(isHe, blockedPkg, interactive)
                if (!addShieldWindow(wm, shieldView, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, interactive) &&
                    Settings.canDrawOverlays(this)
                ) {
                    addShieldWindow(wm, shieldView, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, interactive)
                }
                mainHandler.postDelayed(dismissOverlayRunnable, durationMs)
            } catch (_: Exception) {
            }
        }
    }

    private fun buildShieldView(isHe: Boolean, blockedPkg: String?, interactive: Boolean): View =
        ShomerBlockScreenView.build(
            context = this,
            isHe = isHe,
            blockedPackage = blockedPkg,
            policyLevel = ShomerPrefs(this).policyLevel,
            interactive = interactive,
            onReturnHome = {
                performGlobalAction(GLOBAL_ACTION_HOME)
                activeBlockedPackage = null
                removeInstantShieldOverlay()
            },
            onRequestUnlock = {
                mainHandler.removeCallbacks(delayedHomeRunnable)
                mainHandler.removeCallbacks(dismissOverlayRunnable)
                activeBlockedPackage = null
                removeInstantShieldOverlay()
                try {
                    val reqIntent = Intent(this, MainActivity::class.java).apply {
                        putExtra(MainActivity.EXTRA_OPEN_UNLOCK_REQUEST, true)
                        if (!blockedPkg.isNullOrBlank()) {
                            putExtra(MainActivity.EXTRA_UNLOCK_TARGET_PACKAGE, blockedPkg)
                        }
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    }
                    startActivity(reqIntent)
                } catch (_: Exception) {
                    performGlobalAction(GLOBAL_ACTION_HOME)
                }
            },
        )

    private fun addShieldWindow(
        wm: WindowManager,
        view: View,
        windowType: Int,
        interactive: Boolean,
    ): Boolean {
        return try {
            val flags = if (interactive) {
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
            } else {
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
            }
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                windowType,
                flags,
                PixelFormat.OPAQUE,
            )
            wm.addView(view, params)
            activeOverlayView = view
            true
        } catch (_: Exception) {
            false
        }
    }

    /** Only auto-dismisses the blocking curtain if the blocked app is GONE from ALL interactive windows (incl. Split-Screen/PiP)! */
    private fun maybeDismissShieldOverlay() {
        val blockedPkg = activeBlockedPackage
        if (blockedPkg != null) {
            val prefs = ShomerPrefs(this)
            val currentPkg = activeWindowPackage()?.lowercase()
            val stillInAnyWindow = currentPkg == blockedPkg || findBlockedInInteractiveWindows(
                blockedPackages = setOf(blockedPkg),
                allowedPackages = prefs.allowedAppPackages,
                policyLevel = prefs.policyLevel,
            ) != null
            if (stillInAnyWindow) {
                // Blocked app is STILL visible (foreground, split-screen, floating, or PiP) — keep curtain up!
                performGlobalAction(GLOBAL_ACTION_HOME)
                mainHandler.postDelayed(dismissOverlayRunnable, 700L)
                return
            }
        }
        activeBlockedPackage = null
        removeInstantShieldOverlay()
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
        depth: Int = 0,
        budget: IntArray = intArrayOf(250),
    ): Boolean {
        if (depth > 24 || budget[0] <= 0) return false
        budget[0]--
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
            if (budget[0] <= 0) break
            val child = node.getChild(i) ?: continue
            try {
                if (containsBlockedBrowserState(child, blockImages, blockVideos, blockNews, blockAiMode, blockShopping, blockAds, urlBarBlocked, depth + 1, budget)) {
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
        depth: Int = 0,
        budget: IntArray = intArrayOf(250),
    ): Boolean {
        if (depth > 24 || budget[0] <= 0) return false
        budget[0]--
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
            if (budget[0] <= 0) break
            val child = node.getChild(i) ?: continue
            try {
                if (containsBlockedChannelUi(child, blockedLabels, depth + 1, budget)) return true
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
        isServiceConnected = false
        mainHandler.removeCallbacksAndMessages(null)
        removeInstantShieldOverlay()
        super.onDestroy()
    }

    override fun onInterrupt() {}

    companion object {
        const val PER_PACKAGE_DEBOUNCE_MS = 120L
        const val APP_BLOCK_SHIELD_MS = 1_600L
        const val DOMAIN_GUARD_REFRESH_MS = 3_000L

        /** Live connection state so MainActivity never lies about dead/zombie HyperOS accessibility services. */
        @Volatile
        var isServiceConnected: Boolean = false
            private set

        @Volatile
        private var policyInvalidationEpoch: Long = 0L

        fun invalidatePolicyCache() {
            policyInvalidationEpoch += 1L
        }
    }
}
