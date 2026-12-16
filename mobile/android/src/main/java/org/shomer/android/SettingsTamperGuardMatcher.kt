package org.shomer.android

/**
 * Pure Kotlin Zero-Lockout Settings Anti-Tamper Matcher (ADR-0027).
 *
 * Covers Stock AOSP/Pixel, Xiaomi/Poco MIUI & HyperOS, Samsung One UI, and VPN dialogs.
 *
 * ZERO-LOCKOUT INVARIANT:
 * Returns `true` ONLY when ALL three conditions hold simultaneously:
 *   1. The device is in a locked policy mode (`lockMode != "unlocked"`).
 *   2. The foreground package is a monitored system Settings / PackageInstaller / VPN dialog.
 *   3. Visible screen text explicitly references **Shomer+** AND a tamper action
 *      (Uninstall, Force Stop, Clear Data, Deactivate Device Admin, Disable Accessibility,
 *      or Disconnect VPN).
 *
 * General Settings screens (Wi-Fi, Bluetooth, Display, Sound, Battery, or managing any other app)
 * NEVER match and are NEVER blocked.
 *
 * Zero Android framework imports so every rule is 100% unit-tested on JVM in CI.
 */
object SettingsTamperGuardMatcher {

    val MONITORED_SYSTEM_PACKAGES: Set<String> = setOf(
        "com.android.settings",
        "com.samsung.android.settings",
        "com.miui.securitycenter",
        "com.android.packageinstaller",
        "com.google.android.packageinstaller",
        "com.miui.packageinstaller",
        "com.samsung.android.packageinstaller",
        "com.android.vpndialogs",
    )

    private val SHOMER_IDENTITY_MARKERS: List<String> = listOf(
        "shomer+",
        "shomer",
        "שומר+",
        "שומר",
        "org.shomer.protection",
        "org.shomer.android",
    )

    private val TAMPER_ACTION_MARKERS: List<String> = listOf(
        // Uninstall / Disable
        "uninstall",
        "הסר התקנה",
        "הסרת התקנה",
        "הסר",
        // Force stop / Clear data
        "force stop",
        "כפה עצירה",
        "עצור בכוח",
        "אילוץ עצירה",
        "clear data",
        "clear storage",
        "נקה נתונים",
        "מחק נתונים",
        "נקה אחסון",
        // Device Admin deactivation
        "deactivate",
        "deactivate this device admin",
        "השבת",
        "בטל הפעלה",
        "מנהל מכשיר",
        "device admin",
        // Accessibility disable
        "use shomer+",
        "stop shomer+",
        "השתמש ב-shomer+",
        "עצור את shomer+",
        "הפסק את shomer+",
        "accessibility",
        "נגישות",
        // VPN disconnect / forget
        "disconnect",
        "forget vpn",
        "התנתק",
        "נתק",
        "מחק פרופיל vpn",
        "שכח vpn",
    )

    fun isMonitoredSystemPackage(packageName: String?): Boolean {
        val pkg = packageName?.trim()?.lowercase() ?: return false
        return pkg in MONITORED_SYSTEM_PACKAGES
    }

    /**
     * Evaluates whether the current Settings / PackageInstaller / VPN dialog screen
     * represents an unauthorized attempt to tamper with Shomer+ while locked.
     */
    fun shouldBlockSettingsTamper(
        packageName: String?,
        lockMode: String?,
        visibleTexts: Collection<String>,
    ): Boolean {
        if (!isLocked(lockMode)) return false
        if (!isMonitoredSystemPackage(packageName)) return false
        if (visibleTexts.isEmpty()) return false

        var mentionsShomer = false
        var hasTamperAction = false

        for (raw in visibleTexts) {
            val normalized = raw.trim().lowercase()
            if (normalized.isEmpty()) continue

            if (!mentionsShomer && SHOMER_IDENTITY_MARKERS.any { normalized.contains(it) }) {
                mentionsShomer = true
            }
            if (!hasTamperAction && TAMPER_ACTION_MARKERS.any { normalized.contains(it) }) {
                hasTamperAction = true
            }
            if (mentionsShomer && hasTamperAction) {
                return true
            }
        }
        return false
    }

    private fun isLocked(lockMode: String?): Boolean {
        val mode = lockMode?.trim()?.lowercase() ?: return false
        return mode.isNotEmpty() && mode != "unlocked"
    }
}
