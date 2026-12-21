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
        "com.miui.permcenter",
        "com.miui.powerkeeper",
        "com.android.packageinstaller",
        "com.google.android.packageinstaller",
        "com.miui.packageinstaller",
        "com.samsung.android.packageinstaller",
        "com.android.vpndialogs",
        "com.android.systemui",
        "com.google.android.permissioncontroller",
        "com.android.permissioncontroller",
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
        // Accessibility disable (Hebrew & English, Stock AOSP + MIUI/HyperOS + Samsung)
        "use shomer+",
        "stop shomer+",
        "turn off",
        "השתמש ב-shomer+",
        "השתמש ב-שומר+",
        "שימוש ב-שומר+",
        "עצור את shomer+",
        "הפסק את shomer+",
        "להפסיק",
        "לעצור",
        "עצור",
        "הפסק",
        "כיבוי",
        "accessibility",
        "נגישות",
        // VPN disconnect / forget / Android 13-15 delete
        "disconnect",
        "forget vpn",
        "delete vpn",
        "always-on vpn",
        "block connections without vpn",
        "התנתק",
        "נתק",
        "מחק פרופיל vpn",
        "מחיקת vpn",
        "vpn מופעל תמיד",
        "שכח vpn",
    )

    private val PRIVATE_DNS_BYPASS_MARKERS: List<String> = listOf(
        "private dns",
        "dns פרטי",
        "private dns provider hostname",
        "שם מארח של ספק dns פרטי",
    )

    // Zero-Lockout: substring markers for Private DNS edit dialogs (NEVER short 2-letter strings like "ok")
    private val PRIVATE_DNS_EDIT_SUBSTRING_MARKERS: List<String> = listOf(
        "dns.google",
        "one.one.one.one",
        "cloudflare-dns.com",
        "dns.quad9.net",
        "dns.adguard.com",
        "dns.nextdns.io",
        "private dns provider hostname",
        "designated private dns",
        "שם מארח של ספק dns פרטי",
        "שם מארח",
    )

    // Exact-match button labels so Wi-Fi SSIDs like "BokerTov" or "Nokia_5G" never match "ok"
    private val PRIVATE_DNS_EDIT_EXACT_BUTTONS: Set<String> = setOf(
        "save",
        "apply",
        "ok",
        "שמור",
        "החל",
        "אישור",
    )
    fun isMonitoredSystemPackage(packageName: String?): Boolean {
        val pkg = packageName?.trim()?.lowercase() ?: return false
        return pkg in MONITORED_SYSTEM_PACKAGES
    }

    /**
     * Evaluates whether the current Settings / PackageInstaller / VPN dialog screen
     * represents an unauthorized attempt to tamper with Shomer+ (or bypass DNS via Private DNS) while locked.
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
        var mentionsPrivateDns = false
        var hasPrivateDnsEdit = false

        for (raw in visibleTexts) {
            val normalized = raw.trim().lowercase()
            if (normalized.isEmpty()) continue

            if (!mentionsShomer && SHOMER_IDENTITY_MARKERS.any { normalized.contains(it) }) {
                mentionsShomer = true
            }
            if (!hasTamperAction && TAMPER_ACTION_MARKERS.any { normalized.contains(it) }) {
                hasTamperAction = true
            }
            if (!mentionsPrivateDns && PRIVATE_DNS_BYPASS_MARKERS.any { normalized.contains(it) }) {
                mentionsPrivateDns = true
            }
            if (!hasPrivateDnsEdit &&
                (PRIVATE_DNS_EDIT_EXACT_BUTTONS.contains(normalized) ||
                    PRIVATE_DNS_EDIT_SUBSTRING_MARKERS.any { normalized.contains(it) })
            ) {
                hasPrivateDnsEdit = true
            }
            if ((mentionsShomer && hasTamperAction) || (mentionsPrivateDns && hasPrivateDnsEdit)) {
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
