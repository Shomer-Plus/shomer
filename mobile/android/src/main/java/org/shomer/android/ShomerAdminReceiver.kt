package org.shomer.android

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.os.UserManager

class ShomerAdminReceiver : DeviceAdminReceiver() {
    companion object {
        fun getComponentName(context: Context): ComponentName =
            ComponentName(context.applicationContext, ShomerAdminReceiver::class.java)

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
                dpm.setApplicationHidden(admin, "com.android.vending", true)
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
                    dpm.setApplicationHidden(admin, pkg, true)
                }
            }

            // SAFETY INVARIANT: Do NOT enable Always-On VPN lockdown while ShomerVpnService runs
            // in Safe Private-DNS Guidance Mode (no TUN packet loop), as lockdown without a live
            // packet-forwarding TUN interface would blackhole all device Internet traffic.
        }
    }
}
