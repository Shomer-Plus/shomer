package org.shomer.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SettingsTamperGuardMatcherTest {

    @Test
    fun blocksUninstallAndForceStopOnAospWhenLocked() {
        assertTrue(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.android.settings",
                lockMode = "guardian_pin",
                visibleTexts = listOf("App info", "Shomer+", "Uninstall", "Force stop", "Storage"),
            ),
        )
        assertTrue(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.google.android.packageinstaller",
                lockMode = "cooldown_24h",
                visibleTexts = listOf("שומר+", "האם ברצונך להסיר התקנה של אפליקציה זו?", "הסר התקנה"),
            ),
        )
    }

    @Test
    fun blocksMiuiAndSamsungTamperScreensWhenLocked() {
        assertTrue(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.miui.securitycenter",
                lockMode = "guardian_pin",
                visibleTexts = listOf("פרטי יישום", "Shomer+", "כפה עצירה", "נקה נתונים"),
            ),
        )
        assertTrue(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.samsung.android.settings",
                lockMode = "guardian_pin",
                visibleTexts = listOf("Device admin apps", "Shomer+", "Deactivate"),
            ),
        )
        assertTrue(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.android.vpndialogs",
                lockMode = "guardian_pin",
                visibleTexts = listOf("Shomer+", "Disconnect", "Cancel"),
            ),
        )
    }

    @Test
    fun neverBlocksWhenUnlocked() {
        assertFalse(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.android.settings",
                lockMode = "unlocked",
                visibleTexts = listOf("App info", "Shomer+", "Uninstall", "Force stop"),
            ),
        )
    }

    @Test
    fun zeroLockoutNeverBlocksWifiBluetoothDisplaySoundOrOtherApps() {
        // Wi-Fi settings
        assertFalse(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.android.settings",
                lockMode = "guardian_pin",
                visibleTexts = listOf("Wi-Fi", "Disconnect", "Forget", "Home_5G"),
            ),
        )
        // Bluetooth settings
        assertFalse(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.android.settings",
                lockMode = "guardian_pin",
                visibleTexts = listOf("Bluetooth", "Connected devices", "Disconnect", "AirPods"),
            ),
        )
        // Uninstalling a DIFFERENT app (e.g. a game) must NEVER be blocked
        assertFalse(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.miui.packageinstaller",
                lockMode = "guardian_pin",
                visibleTexts = listOf("Subway Surfers", "הסר התקנה", "ביטול"),
            ),
        )
        // Viewing Shomer+ in Battery settings (no tamper token) must NEVER be blocked
        assertFalse(
            SettingsTamperGuardMatcher.shouldBlockSettingsTamper(
                packageName = "com.miui.securitycenter",
                lockMode = "guardian_pin",
                visibleTexts = listOf("חיסכון בסוללה", "Shomer+", "אין הגבלות"),
            ),
        )
    }
}
