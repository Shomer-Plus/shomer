package org.shomer.android

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.util.Log
import androidx.core.content.ContextCompat
import org.shomer.protection.ShomerPrefs

/**
 * Automatically restarts Shomer+ local DNS VPN protection after device reboot or app update.
 */
class ShomerBootReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "ShomerBootReceiver"
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_USER_UNLOCKED &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED &&
            action != "android.intent.action.QUICKBOOT_POWERON" &&
            action != "com.htc.intent.action.QUICKBOOT_POWERON"
        ) {
            return
        }

        val prefs = ShomerPrefs(context)
        if (!prefs.isPaired) return

        // Re-arm 15-minute unattended WorkManager progressive sync after reboot / app update
        org.shomer.protection.ProgressiveSyncScheduler.schedule(context)

        // Only start VPN if user already granted VPN consent; never fail silently on Android 12-15 FGS restrictions
        if (VpnService.prepare(context) == null) {
            try {
                val svcIntent = Intent(context, ShomerVpnService::class.java).apply {
                    this.action = ShomerVpnService.ACTION_START
                }
                ContextCompat.startForegroundService(context, svcIntent)
                Log.i(TAG, "Auto-started ShomerVpnService after $action")
            } catch (e: Exception) {
                Log.w(TAG, "Could not auto-start ShomerVpnService on $action: ${e.message}")
                ShomerVpnService.showProtectionStoppedAlert(context)
            }
        } else {
            ShomerVpnService.showProtectionStoppedAlert(context)
        }
    }
}
