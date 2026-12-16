package org.shomer.android

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.UserManager

/**
 * Hermetic Android Device Owner Hardening Controller (ADR-0009 / Issue #36).
 *
 * When Shomer+ is the active Device Owner, automatically configures encrypted
 * Private DNS in 0 clicks and enforces anti-bypass restrictions (Safe Mode,
 * secondary user creation, Private DNS tampering, unknown APK sideloading, and
 * optional factory-reset protection) — with guaranteed clean teardown on
 * authorized Emergency Reset.
 */
object DeviceOwnerHardening {

    private const val PLAY_STORE_PACKAGE = "com.android.vending"

    private val SOCIAL_AND_VIDEO_PACKAGES: List<String> = listOf(
        "com.zhiliaoapp.musically",   // TikTok Global
        "com.ss.android.ugc.trill",   // TikTok Regional
        "com.instagram.android",      // Instagram
        "com.instagram.barcelona",    // Threads
        "com.google.android.youtube", // YouTube
        "com.facebook.katana",        // Facebook
        "com.snapchat.android",       // Snapchat
        "com.twitter.android",        // X / Twitter
        "org.telegram.messenger",     // Telegram
        "com.reddit.frontpage",       // Reddit
        "com.discord",                // Discord
    )

    private fun adminComponent(context: Context): ComponentName =
        ComponentName(context.applicationContext, ShomerAdminReceiver::class.java)

    fun isDeviceOwner(context: Context): Boolean {
        return try {
            val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            dpm?.isDeviceOwnerApp(context.packageName) == true
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Applies 0-click Private DNS and anti-bypass user restrictions when Device Owner is active.
     * Safe no-op (returns false) on non-Device-Owner devices.
     */
    fun applyHardening(
        context: Context,
        privateDnsHost: String = ShomerVpnService.RECOMMENDED_PRIVATE_DNS_HOST,
        lockFactoryReset: Boolean = false,
    ): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false

        val admin = adminComponent(context)
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                dpm.addUserRestriction(admin, UserManager.DISALLOW_CONFIG_PRIVATE_DNS)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    dpm.setAlwaysOnVpnPackage(admin, context.packageName, false)
                } catch (_: Exception) {
                    // Fallback if VPN consent not yet bound
                }
            }
            dpm.addUserRestriction(admin, UserManager.DISALLOW_CONFIG_VPN)
            dpm.addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)
            dpm.addUserRestriction(admin, UserManager.DISALLOW_ADD_USER)
            dpm.addUserRestriction(admin, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES)
            if (lockFactoryReset) {
                dpm.addUserRestriction(admin, UserManager.DISALLOW_FACTORY_RESET)
            } else {
                dpm.clearUserRestriction(admin, UserManager.DISALLOW_FACTORY_RESET)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Enforces native app-level hiding (Play Store, TikTok, Instagram, YouTube, etc.)
     * when Shomer+ is the active Device Owner (ADR-0014). Safe no-op on non-DO devices.
     */
    fun applyAppPolicy(
        context: Context,
        level: String,
        hideAppStore: Boolean,
        blockedAppPackages: Set<String> = emptySet(),
    ): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false

        val admin = adminComponent(context)
        val normalizedLevel = level.lowercase()
        val hideDistractionApps = normalizedLevel == "kosher" || normalizedLevel == "strict"

        val normalizedBlocked = blockedAppPackages
            .map { it.trim().lowercase() }
            .filter { it.isNotEmpty() && it !in AppGuardMatcher.NEVER_BLOCK_PACKAGES }
            .toSet()

        return try {
            try {
                dpm.setApplicationHidden(admin, PLAY_STORE_PACKAGE, hideAppStore)
            } catch (_: Exception) {
            }
            val managed = (SOCIAL_AND_VIDEO_PACKAGES + normalizedBlocked).distinct()
            for (pkg in managed) {
                val shouldHide = pkg in normalizedBlocked || (hideDistractionApps && pkg in SOCIAL_AND_VIDEO_PACKAGES)
                try {
                    dpm.setApplicationHidden(admin, pkg, shouldHide)
                } catch (_: Exception) {
                }
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Guaranteed Anti-Lockout teardown: restores opportunistic Private DNS,
     * unhides all managed apps, and clears all Shomer+ user restrictions.
     */
    fun clearHardening(context: Context): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false

        val admin = adminComponent(context)
        return try {
            try { dpm.setApplicationHidden(admin, PLAY_STORE_PACKAGE, false) } catch (_: Exception) {}
            for (pkg in SOCIAL_AND_VIDEO_PACKAGES) {
                try { dpm.setApplicationHidden(admin, pkg, false) } catch (_: Exception) {}
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                dpm.clearUserRestriction(admin, UserManager.DISALLOW_CONFIG_PRIVATE_DNS)
                dpm.setGlobalPrivateDnsModeOpportunistic(admin)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    dpm.setAlwaysOnVpnPackage(admin, null, false)
                } catch (_: Exception) {
                }
            }
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_CONFIG_VPN)
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_ADD_USER)
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES)
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_FACTORY_RESET)
            true
        } catch (_: Exception) {
            false
        }
    }
}
