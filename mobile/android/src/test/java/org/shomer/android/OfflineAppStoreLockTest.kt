package org.shomer.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OfflineAppStoreLockTest {

    @Test
    fun locksPlayStoreAndOemStoresOfflineWhenHideAppStoreEnabled() {
        val offlinePkgs = AppGuardMatcher.defaultOfflineBlockedPackages(
            policyLevel = "family",
            hideAppStore = true,
            hasSyncedServerPackages = false,
        )
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.android.vending", offlinePkgs))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.xiaomi.mipicks", offlinePkgs))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.sec.android.app.samsungapps", offlinePkgs))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("org.fdroid.fdroid", offlinePkgs))
    }

    @Test
    fun blocksYouTubeOfflineOnStrictAndKosherBeforeServerSync() {
        val offlineKosher = AppGuardMatcher.defaultOfflineBlockedPackages(
            policyLevel = "kosher",
            hideAppStore = false,
            hasSyncedServerPackages = false,
        )
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.google.android.youtube", offlineKosher))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.zhiliaoapp.musically", offlineKosher))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage("com.android.vending", offlineKosher))
    }

    @Test
    fun neverHardBlocksSystemSettingsOrPackageInstallers() {
        val everything = AppGuardMatcher.NEVER_BLOCK_PACKAGES + "com.google.android.youtube"
        assertFalse(AppGuardMatcher.shouldBlockAppPackage("com.android.settings", everything))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage("com.miui.securitycenter", everything))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage("com.samsung.android.settings", everything))
        assertFalse(AppGuardMatcher.shouldBlockAppPackage("com.android.vpndialogs", everything))
        assertTrue(AppGuardMatcher.shouldBlockAppPackage("com.google.android.youtube", everything))
    }
}
