package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Adversarial Red-Team Regression Suite — Replays the EXACT bugs that broke POCO/HyperOS:
 *   Attack 1: POCO Launcher tap (t=1000ms) -> TikTok window open (t=1080ms) debounce race.
 *   Attack 2: MIUI Floating Window / Split-Screen bypass (Chrome focused, TikTok floating).
 *   Attack 3: Family level + Dashboard explicit block of TikTok & Instagram.
 *   Attack 4: Legacy `standard` APK escaping into full `shomer-release.apk` on update.
 */
class RedTeamAppLockRegressionTest {

    @Test
    fun attack1_pocoLauncherTapNeverSwallowsRealAppWindowSlam() {
        val gate = AppGuardMatcher.SlamDebounceGate(windowDebounceMs = 120L)
        val tiktok = "com.zhiliaoapp.musically"

        // t=1000ms: User taps TikTok icon on POCO Launcher
        assertTrue("Launcher tap MUST fire instant pre-launch curtain", gate.shouldAllowSlam(tiktok, isLauncherClick = true, nowMs = 1000L))
        // t=1080ms: POCO Launcher finishes launching TikTok window (80ms later!)
        assertTrue(
            "CRITICAL REGRESSION: Real TikTok window open 80ms after launcher tap MUST NEVER be swallowed by debounce!",
            gate.shouldAllowSlam(tiktok, isLauncherClick = false, nowMs = 1080L),
        )
        // t=1120ms: Duplicate window event 40ms later is safely debounced
        assertFalse("Duplicate window event within 120ms is debounced", gate.shouldAllowSlam(tiktok, isLauncherClick = false, nowMs = 1120L))
        // t=1220ms: Retry after 120ms fires cleanly
        assertTrue("Window slam retry after debounce window fires", gate.shouldAllowSlam(tiktok, isLauncherClick = false, nowMs = 1220L))
    }

    @Test
    fun attack2_miuiFloatingWindowAndSplitScreenBlockedAppIsDetected() {
        val blocked = AppGuardMatcher.effectiveBlockedPackages(
            syncedBlockedPackages = setOf("com.zhiliaoapp.musically", "com.instagram.android"),
            allowedAppPackages = emptySet(),
            policyLevel = "family",
            hideAppStore = false,
        )

        // Chrome is focused while TikTok is open in a MIUI floating window / split-screen
        val detected = AppGuardMatcher.findFirstBlockedVisibleWindow(
            visibleWindowPackages = listOf("com.android.chrome", "com.zhiliaoapp.musically"),
            blockedPackages = blocked,
            allowedPackages = emptySet(),
            policyLevel = "family",
        )
        assertEquals("com.zhiliaoapp.musically", detected)

        // Safe floating windows (Chrome + WhatsApp) must never trigger
        val safeDetected = AppGuardMatcher.findFirstBlockedVisibleWindow(
            visibleWindowPackages = listOf("com.android.chrome", "com.whatsapp"),
            blockedPackages = blocked,
            allowedPackages = emptySet(),
            policyLevel = "family",
        )
        assertNull(safeDetected)
    }

    @Test
    fun attack3_familyLevelWithExplicitDashboardBlockBlocksTikTokAndInstagram() {
        val syncedFromDashboard = setOf(
            "com.zhiliaoapp.musically",
            "com.ss.android.ugc.trill",
            "com.instagram.android",
            "com.instagram.lite",
        )
        val effective = AppGuardMatcher.effectiveBlockedPackages(
            syncedBlockedPackages = syncedFromDashboard,
            allowedAppPackages = emptySet(),
            policyLevel = "family",
            hideAppStore = false,
        )

        assertTrue(AppGuardMatcher.shouldBlockAppPackageWithHeuristics("com.zhiliaoapp.musically", effective, emptySet(), "family"))
        assertTrue(AppGuardMatcher.shouldBlockAppPackageWithHeuristics("com.instagram.android", effective, emptySet(), "family"))
        assertNotNull(AppGuardMatcher.matchBlockedLauncherLabel("TikTok", effective))
        assertNotNull(AppGuardMatcher.matchBlockedLauncherLabel("טיקטוק", effective))
        assertNotNull(AppGuardMatcher.matchBlockedLauncherLabel("Instagram", effective))
        assertNotNull(AppGuardMatcher.matchBlockedLauncherLabel("אינסטגרם", effective))
    }

    @Test
    fun attack4_legacyStandardUserAutoUpgradesToFullEnterpriseApk() {
        val manifest = AppUpdateEvaluator.Manifest(
            latestVersionCode = 49,
            minRequiredVersionCode = 48,
            latestVersionName = "0.0.0.6",
            standardApkUrl = "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.0.6/shomer-release.apk",
            enterpriseApkUrl = "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.0.6/shomer-release.apk",
            releaseNotesHe = "עדכון אבטחה",
            releaseNotesEn = "Security update",
        )
        val decision = AppUpdateEvaluator.evaluate(
            currentVersionCode = 47,
            isEnterpriseFlavor = false,
            manifest = manifest,
        )
        assertEquals(AppUpdateEvaluator.Status.MANDATORY_UPDATE, decision.status)
        assertTrue(
            "Legacy standard APK MUST auto-upgrade to full shomer-release.apk!",
            decision.apkUrl.endsWith("/shomer-release.apk"),
        )
    }

    @Test
    fun flagshipBlockScreen_friendlyNamesAndPolicyLabels() {
        assertEquals("ווינר (Winner)", AppGuardMatcher.friendlyAppName("il.co.winner", isHe = true))
        assertEquals("Winner", AppGuardMatcher.friendlyAppName("il.co.winner", isHe = false))
        assertEquals("טוטו (Toto)", AppGuardMatcher.friendlyAppName("il.co.toto", isHe = true))
        assertEquals("Bet365", AppGuardMatcher.friendlyAppName("com.bet365.sports", isHe = true))
        assertEquals("אפליקציית הימורים", AppGuardMatcher.friendlyAppName("com.unknown.casino.vip", isHe = true))
        assertEquals("טיקטוק", AppGuardMatcher.friendlyAppName("com.zhiliaoapp.musically", isHe = true))
        assertEquals("כשר מלא", AppGuardMatcher.friendlyPolicyLevelName("kosher", isHe = true))
        assertEquals("משפחה", AppGuardMatcher.friendlyPolicyLevelName("family", isHe = true))
    }
}
