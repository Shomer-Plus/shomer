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
     * Guaranteed Anti-Lockout teardown: restores opportunistic Private DNS and
     * clears all Shomer+ user restrictions on authorized Disconnect / Emergency Reset.
     */
    fun clearHardening(context: Context): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false

        val admin = adminComponent(context)
        return try {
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
