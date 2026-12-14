package org.shomer.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.VpnService
import android.os.Build
import android.provider.Settings
import android.util.Log
import org.shomer.protection.ShomerPrefs

/**
 * Shomer Android Protection Service (Anti-Lockout Safe Mode).
 *
 * SAFETY INVARIANT:
 * Never call `VpnService.Builder().addRoute(...).establish()` without an active,
 * verified userspace packet-forwarding DNS loop reading and writing the TUN fd.
 * Opening an unread TUN interface that captures DNS traffic (e.g. `1.1.1.3/32`)
 * blackholes all DNS queries and completely breaks the device's Internet access.
 *
 * Until the full userspace IPv4/IPv6 UDP DNS packet forwarder is implemented,
 * this service runs strictly as a foreground status notification that guides
 * the user to enable Android Private DNS (DNS-over-TLS, e.g.
 * `family.cloudflare-dns.com` or a Shomer DoT endpoint) in system network
 * settings without intercepting or dropping any device traffic.
 */
class ShomerVpnService : VpnService() {

    companion object {
        private const val TAG = "ShomerVpnService"
        private const val CHANNEL_ID = "shomer_protection_status"
        private const val NOTIFICATION_ID = 1001
        const val ACTION_STOP = "org.shomer.android.ACTION_STOP_PROTECTION"
        const val RECOMMENDED_PRIVATE_DNS_HOST = "family.cloudflare-dns.com"
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopProtection()
            return START_NOT_STICKY
        }

        ensureNotificationChannel()
        val notification = buildGuidanceNotification()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        Log.i(
            TAG,
            "Shomer protection active in safe Private-DNS guidance mode (no TUN blackhole). " +
                "Recommended Private DNS (DoT): $RECOMMENDED_PRIVATE_DNS_HOST",
        )
        return START_STICKY
    }

    private fun ensureNotificationChannel() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val existing = manager.getNotificationChannel(CHANNEL_ID)
        if (existing == null) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Shomer Content Protection",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Shows Shomer protection status and Private DNS (DoT) setup guidance"
            }
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildGuidanceNotification(): Notification {
        val prefs = ShomerPrefs(this)
        val dnsSettingsIntent = Intent(Settings.ACTION_WIRELESS_SETTINGS).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val openSettingsPendingIntent = PendingIntent.getActivity(
            this,
            0,
            dnsSettingsIntent,
            pendingFlags,
        )

        val title = if (prefs.isPaired) {
            "Shomer Active · ${prefs.policyLevel.uppercase()} (v${prefs.policyVersion})"
        } else {
            "Shomer Protection Active (Safe Mode)"
        }
        val subtitle = "Private DNS (DoT): $RECOMMENDED_PRIVATE_DNS_HOST"

        return Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setOngoing(true)
            .setContentIntent(openSettingsPendingIntent)
            .build()
    }

    private fun stopProtection() {
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}
