package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Device-level Zero-Open App Lock: "Allow Always Wins" overrides, pre-launch launcher label
 * interception, Netflix / Play Store / GetApps mapping, Device Owner suspension plan and the
 * post-update missing-permission guidance card.
 */
class AllowAlwaysWinsAndLauncherLockTest {

    private val youtube = AppGuardMatcher.YOUTUBE_PACKAGE
    private val netflix = AppGuardMatcher.NETFLIX_PACKAGE
    private val playStore = AppGuardMatcher.PLAY_STORE_PACKAGE

    private fun kosherWithStoreLock(
        synced: Set<String> = emptySet(),
        allowed: Set<String> = emptySet(),
    ): Set<String> = AppGuardMatcher.effectiveBlockedPackages(
        syncedBlockedPackages = synced,
        allowedAppPackages = allowed,
        policyLevel = "kosher",
        hideAppStore = true,
    )

    // ---- Allow Always Wins ----

    @Test
    fun kosherOfflineDefaultsBlockYouTubeNetflixAndPlayStoreWhenNothingAllowed() {
        val effective = kosherWithStoreLock()
        assertTrue(AppGuardMatcher.shouldBlockAppPackage(youtube, effective))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage(netflix, effective))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage(playStore, effective))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.xiaomi.mipicks", effective))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.xiaomi.discover", effective))
    }

    @Test
    fun explicitlyAllowedYouTubeAndNetflixAreNeverReBlockedByOfflineDefaults() {
        val effective = kosherWithStoreLock(allowed = setOf(youtube, netflix))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage(youtube, effective))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage(netflix, effective))
        // Other defaults stay locked.
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.zhiliaoapp.musically", effective))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage(playStore, effective))
    }

    @Test
    fun allowOverridesEvenAnExplicitServerBlockEntry() {
        val effective = kosherWithStoreLock(synced = setOf(youtube, "com.whatsapp"), allowed = setOf(youtube))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage(youtube, effective))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.whatsapp", effective))
    }

    @Test
    fun allowedPlayStoreUnlocksStoreDespiteHideAppStore() {
        val effective = kosherWithStoreLock(allowed = setOf(playStore))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage(playStore, effective))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.xiaomi.mipicks", effective))
    }

    @Test
    fun allowMatchingIsCaseAndWhitespaceInsensitive() {
        val effective = kosherWithStoreLock(allowed = setOf("  COM.Google.Android.YouTube ", "Com.Netflix.MediaClient"))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage(youtube, effective))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage(netflix, effective))
    }

    @Test
    fun neverBlockPackagesAreExcludedFromEffectiveSet() {
        val effective = kosherWithStoreLock(synced = setOf("com.android.settings", "org.shomer.protection", "com.miui.home"))
        assertFalse("com.android.settings" in effective)
        assertFalse("org.shomer.protection" in effective)
        assertFalse("com.miui.home" in effective)
    }

    @Test
    fun familyLevelWithoutStoreLockDoesNotBlockYouTubeOrNetflixByDefault() {
        val effective = AppGuardMatcher.effectiveBlockedPackages(emptySet(), emptySet(), "family", hideAppStore = false)
        assertFalse(AppGuardMatcher.shouldBlockAppPackage(youtube, effective))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage(netflix, effective))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage(playStore, effective))
    }

    @Test
    fun serverSyncedNetflixIsBlockedOnFamilyLevel() {
        val effective = AppGuardMatcher.effectiveBlockedPackages(setOf(netflix), emptySet(), "family", hideAppStore = false)
        assertTrue(AppGuardMatcher.shouldBlockAppPackage(netflix, effective))
    }

    // ---- Pre-launch launcher label interception ----

    @Test
    fun launcherLabelsMatchYouTubeNetflixPlayStoreGetAppsTikTokInHebrewAndEnglish() {
        val effective = kosherWithStoreLock()
        assertEquals(youtube, AppGuardMatcher.matchBlockedLauncherLabel("YouTube", effective))
        assertEquals(youtube, AppGuardMatcher.matchBlockedLauncherLabel("יוטיוב", effective))
        assertEquals(netflix, AppGuardMatcher.matchBlockedLauncherLabel("Netflix", effective))
        assertEquals(netflix, AppGuardMatcher.matchBlockedLauncherLabel("נטפליקס", effective))
        assertEquals(playStore, AppGuardMatcher.matchBlockedLauncherLabel("Play Store", effective))
        assertEquals(playStore, AppGuardMatcher.matchBlockedLauncherLabel("חנות Play", effective))
        assertEquals(playStore, AppGuardMatcher.matchBlockedLauncherLabel("Google Play", effective))
        assertTrue(AppGuardMatcher.matchBlockedLauncherLabel("GetApps", effective) in AppGuardMatcher.GETAPPS_PACKAGES)
        assertTrue(
            AppGuardMatcher.matchBlockedLauncherLabel("TikTok", effective) in
                setOf("com.zhiliaoapp.musically", "com.ss.android.ugc.trill", "com.zhiliaoapp.musically.go"),
        )
        assertTrue(AppGuardMatcher.matchBlockedLauncherLabel("טיקטוק", effective) != null)
        assertEquals("com.instagram.android", AppGuardMatcher.matchBlockedLauncherLabel("אינסטגרם", effective))
        assertEquals("com.instagram.android", AppGuardMatcher.matchBlockedLauncherLabel("Instagram", effective))
    }

    @Test
    fun launcherLabelNormalizationHandlesCaseBidiMarksAndOemSuffixes() {
        val effective = kosherWithStoreLock()
        assertEquals(youtube, AppGuardMatcher.matchBlockedLauncherLabel("  youtube  ", effective))
        assertEquals(youtube, AppGuardMatcher.matchBlockedLauncherLabel("\u200FYouTube\u200E", effective))
        assertEquals(netflix, AppGuardMatcher.matchBlockedLauncherLabel("Netflix, 3 notifications", effective))
        assertEquals(playStore, AppGuardMatcher.matchBlockedLauncherLabel("PLAY   STORE", effective))
    }

    @Test
    fun launcherLabelMatchesOnlyWhenPackageIsEffectivelyBlocked() {
        val allowedYoutube = kosherWithStoreLock(allowed = setOf(youtube, "com.google.android.apps.youtube.kids"))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("YouTube", allowedYoutube))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("יוטיוב", allowedYoutube))
        val familyNoStore = AppGuardMatcher.effectiveBlockedPackages(emptySet(), emptySet(), "family", hideAppStore = false)
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("Netflix", familyNoStore))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("Play Store", familyNoStore))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("YouTube", emptySet()))
    }

    @Test
    fun launcherLabelNeverFalsePositivesOnSettingsChromeWhatsAppOrSentences() {
        val effective = kosherWithStoreLock(synced = setOf("com.android.chrome", "com.whatsapp"))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("Settings", effective))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("הגדרות", effective))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("Chrome", effective))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("WhatsApp", effective))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("וואטסאפ", effective))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("Google", effective))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("Watch YouTube videos with friends", effective))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel("", effective))
        assertNull(AppGuardMatcher.matchBlockedLauncherLabel(null, effective))
    }

    @Test
    fun launcherPackageDetectionCoversMajorOemsButNotRegularApps() {
        listOf(
            "com.miui.home",
            "com.mi.android.globallauncher",
            "com.sec.android.app.launcher",
            "com.google.android.apps.nexuslauncher",
            "com.android.launcher3",
            "org.lineageos.trebuchet",
            "com.poco.launcher",
        ).forEach { assertTrue(it, AppGuardMatcher.isLauncherPackage(it)) }
        listOf("com.android.chrome", "com.whatsapp", "com.android.settings", "com.google.android.youtube", null, "")
            .forEach { assertFalse("$it", AppGuardMatcher.isLauncherPackage(it)) }
    }

    // ---- Netflix / store display labels ----

    @Test
    fun netflixPlayStoreAndGetAppsHaveCleanFriendlyNames() {
        assertEquals("נטפליקס", AppGuardMatcher.friendlyAppName(netflix, isHe = true))
        assertEquals("Netflix", AppGuardMatcher.friendlyAppName(netflix, isHe = false))
        assertEquals("Google Play Store", AppGuardMatcher.friendlyAppName(playStore, isHe = false))
        assertEquals("חנות Google Play", AppGuardMatcher.friendlyAppName(playStore, isHe = true))
        assertEquals("GetApps", AppGuardMatcher.friendlyAppName("com.xiaomi.mipicks", isHe = false))
        assertEquals("GetApps", AppGuardMatcher.friendlyAppName("com.xiaomi.discover", isHe = false))
        assertEquals("YouTube", AppGuardMatcher.friendlyAppName(youtube, isHe = true))
    }

    // ---- Device Owner suspension plan ----

    @Test
    fun suspensionPlanSuspendsBlockedAndReleasesAllowedAndStalePackages() {
        val plan = AppGuardMatcher.planPackageSuspension(
            blockedPackages = setOf(youtube, netflix, playStore, "com.android.settings"),
            allowedPackages = setOf(netflix),
            previouslySuspended = setOf("com.zhiliaoapp.musically", youtube),
        )
        assertEquals(setOf(youtube, playStore), plan.toSuspend)
        assertTrue(netflix in plan.toUnsuspend)
        assertTrue("com.zhiliaoapp.musically" in plan.toUnsuspend)
        assertFalse(youtube in plan.toUnsuspend)
        assertFalse("com.android.settings" in plan.toSuspend)
    }

    // ---- Post-update missing permission guidance ----

    @Test
    fun permissionCardShownOnlyForPairedEnterpriseWithMissingPermission() {
        val missingBoth = AppLockPermissionGuidance.evaluate(true, true, accessibilityEnabled = false, canDrawOverlays = false)
        assertTrue(missingBoth.showCard && missingBoth.needsAccessibility && missingBoth.needsOverlay)

        val overlayOnly = AppLockPermissionGuidance.evaluate(true, true, accessibilityEnabled = true, canDrawOverlays = false)
        assertTrue(overlayOnly.showCard && !overlayOnly.needsAccessibility && overlayOnly.needsOverlay)

        assertFalse(AppLockPermissionGuidance.evaluate(true, true, accessibilityEnabled = true, canDrawOverlays = true).showCard)
        assertFalse(AppLockPermissionGuidance.evaluate(false, true, accessibilityEnabled = false, canDrawOverlays = false).showCard)
        assertFalse(AppLockPermissionGuidance.evaluate(true, false, accessibilityEnabled = false, canDrawOverlays = false).showCard)
        assertTrue(AppLockPermissionGuidance.TITLE_HE.contains("YouTube / Netflix / Play Store"))
    }
}
