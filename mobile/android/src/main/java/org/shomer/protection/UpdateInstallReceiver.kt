package org.shomer.protection

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.widget.Toast

/**
 * Receives Android's PackageInstaller.Session commit status and launches the system
 * confirmation dialog cleanly (eliminating FileProvider self-update deadlocks on MIUI/Poco).
 */
class UpdateInstallReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirmIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_INTENT)
                }
                if (confirmIntent != null) {
                    confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    try {
                        context.startActivity(confirmIntent)
                    } catch (_: Exception) {
                    }
                }
            }
            PackageInstaller.STATUS_SUCCESS -> {
                // System will restart ShomerVpnService via MY_PACKAGE_REPLACED
            }
            PackageInstaller.STATUS_FAILURE_ABORTED -> {
                // User cancelled install dialog
            }
            else -> {
                val msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
                Toast.makeText(
                    context,
                    if (ShomerPrefs(context).isHebrew) "העדכון לא הושלם (${msg ?: status})" else "Update failed (${msg ?: status})",
                    Toast.LENGTH_LONG,
                ).show()
            }
        }
    }
}
