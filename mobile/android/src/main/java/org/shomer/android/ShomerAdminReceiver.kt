package org.shomer.android

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.UserManager
import org.shomer.protection.ShomerPrefs

/**
 * Shomer+ Device Admin & Device Owner Receiver (ADR-0009 / ADR-0027).
 *
 * - On standard (non-Device-Owner) devices, activating Device Admin prevents casual
 *   uninstallation of Shomer+ without scary wipe-data/reset-password permissions.
 * - On Device Owner devices, enforces full enterprise hardening and app hiding.
 */
class ShomerAdminReceiver : DeviceAdminReceiver() {

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        val prefs = ShomerPrefs(context)
        return if (prefs.isHebrew) {
            "כיבוי הרשאת מנהל המכשיר של שומר+ יאפשר הסרה של ההגנה. אם המכשיר נעול, יש לאשר שחרור מהאיזור האישי תחילה."
        } else {
            "Disabling Shomer+ Device Admin allows removing protection. If this device is locked, approve an unlock request from the web dashboard first."
        }
    }

    companion object {
        fun getComponentName(context: Context): ComponentName =
            ComponentName(context.applicationContext, ShomerAdminReceiver::class.java)

        fun isAdminActive(context: Context): Boolean {
            return try {
                val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
                    ?: return false
                dpm.isAdminActive(getComponentName(context))
            } catch (_: Exception) {
                false
            }
        }

        fun createActivateAdminIntent(context: Context, isHe: Boolean): Intent {
            val explanation = if (isHe) {
                "הפעלת הגנת מנהל מכשיר מונעת הסרה מקרית של שומר+ בזמן נעילה. לא נדרשת הרשאת מחיקת נתונים או איפוס סיסמה."
            } else {
                "Activating Device Admin prevents accidental uninstallation of Shomer+ while locked. No data-wipe or password-reset permissions are requested."
            }
            return Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, getComponentName(context))
                putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, explanation)
            }
        }

        /**
         * Cleanly deactivates Device Admin during an authorized Emergency Reset so the user
         * is never locked out of uninstalling Shomer+ once unlocked.
         */
        fun deactivateAdmin(context: Context): Boolean {
            return try {
                val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
                    ?: return false
                val admin = getComponentName(context)
                if (dpm.isAdminActive(admin)) {
                    dpm.removeActiveAdmin(admin)
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        fun applyKosherPolicy(
            context: Context,
            allowedPackages: Set<String>,
            lockPlayStore: Boolean,
        ) {
            val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val admin = getComponentName(context)
            if (!dpm.isDeviceOwnerApp(context.packageName)) return

            dpm.setUninstallBlocked(admin, context.packageName, true)
            dpm.addUserRestriction(admin, UserManager.DISALLOW_CONFIG_VPN)
            dpm.addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)

            if (lockPlayStore) {
                dpm.addUserRestriction(admin, UserManager.DISALLOW_INSTALL_APPS)
                dpm.addUserRestriction(admin, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES)
                for (storePkg in AppGuardMatcher.APP_STORE_PACKAGES) {
                    try {
                        dpm.setApplicationHidden(admin, storePkg, true)
                    } catch (_: Exception) {
                    }
                }
            }

            val blockedByDefault = listOf(
                "com.google.android.youtube",
                "com.zhiliaoapp.musically",
                "com.instagram.android",
                "com.twitter.android",
                "com.reddit.frontpage",
                "com.snapchat.android",
            )
            for (pkg in blockedByDefault) {
                if (pkg !in allowedPackages) {
                    try {
                        dpm.setApplicationHidden(admin, pkg, true)
                    } catch (_: Exception) {
                    }
                }
            }
        }
    }
}
