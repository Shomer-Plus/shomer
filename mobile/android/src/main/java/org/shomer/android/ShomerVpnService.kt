package org.shomer.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.util.Log
import org.shomer.protection.MainActivity
import org.shomer.protection.ShomerApiClient
import org.shomer.protection.ShomerPrefs
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Shomer+ On-Device Local DNS-Only VPN Filter Service with 15-Second Background Auto-Sync.
 *
 * ANTI-LOCKOUT ARCHITECTURE:
 * 1. Routes ONLY the single virtual DNS IP (`10.215.173.2/32`) through the TUN interface.
 *    All regular web/app traffic (HTTP/HTTPS/WhatsApp/Waze) bypasses the TUN at native speed.
 * 2. Calls `addDisallowedApplication(packageName)` so Shomer+'s own background sync and
 *    upstream DNS sockets never loop back into the VPN.
 * 3. Runs a lightweight background policy sync every 15 seconds (even when the app UI is
 *    closed!). Whenever policyVersion or blockedDomains changes, it immediately reloads
 *    rules and refreshes the TUN interface so Android flushes stale DNS caches.
 * 4. Every allowed DNS query is forwarded via a `protect()`ed UDP socket with automatic
 *    multi-upstream failover (`1.1.1.3` -> `1.0.0.3` -> `9.9.9.9`).
 */
class ShomerVpnService : VpnService() {

    companion object {
        private const val TAG = "ShomerVpnService"
        private const val CHANNEL_ID = "shomer_protection_status"
        private const val NOTIFICATION_ID = 1001
        private const val VIRTUAL_VPN_ADDRESS = "10.215.173.1"
        private const val VIRTUAL_DNS_SERVER = "10.215.173.2"
        private const val UPSTREAM_TIMEOUT_MS = 1800
        private const val BACKGROUND_SYNC_INTERVAL_SEC = 15L

        const val ACTION_START = "org.shomer.android.ACTION_START_PROTECTION"
        const val ACTION_STOP = "org.shomer.android.ACTION_STOP_PROTECTION"
        const val ACTION_RELOAD_POLICY = "org.shomer.android.ACTION_RELOAD_POLICY"
        const val RECOMMENDED_PRIVATE_DNS_HOST = "family.cloudflare-dns.com"

        @Volatile
        var isVpnActive: Boolean = false
            private set
    }

    private val running = AtomicBoolean(false)
    private val tunWriteLock = Any()
    private val vpnLifecycleLock = Any()

    @Volatile
    private var vpnInterface: ParcelFileDescriptor? = null
    private var readerThread: Thread? = null
    private var workerPool: ExecutorService? = null
    private var syncScheduler: ScheduledExecutorService? = null

    @Volatile
    private var blockedDomains: Set<String> = emptySet()

    @Volatile
    private var allowedDomains: Set<String> = emptySet()

    @Volatile
    private var upstreamServers: List<String> = ShomerPrefs.DEFAULT_UPSTREAM_DNS

    @Volatile
    private var lastAppliedPolicyVersion: Int = -1

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopProtection()
                return START_NOT_STICKY
            }
            ACTION_RELOAD_POLICY -> {
                val changed = reloadPolicyFromPrefs()
                if (isVpnActive) {
                    if (changed) {
                        restartLocalDnsVpn()
                    } else {
                        updateForegroundNotification()
                    }
                }
                ensureBackgroundSyncScheduler()
                return START_STICKY
            }
        }

        reloadPolicyFromPrefs()
        ensureNotificationChannel()
        startForegroundCompat(buildNotification(vpnLive = isVpnActive))
        ensureBackgroundSyncScheduler()

        if (prepare(this) == null) {
            startLocalDnsVpn()
        } else {
            Log.i(TAG, "VPN consent not yet granted; waiting for user 1-tap activation in app.")
            isVpnActive = false
            updateForegroundNotification()
        }

        return START_STICKY
    }

    override fun onRevoke() {
        Log.w(TAG, "VPN permission revoked by system/user — tearing down cleanly.")
        stopProtection()
        super.onRevoke()
    }

    override fun onDestroy() {
        stopBackgroundSyncScheduler()
        teardownVpn()
        super.onDestroy()
    }

    private fun ensureBackgroundSyncScheduler() {
        synchronized(vpnLifecycleLock) {
            if (syncScheduler != null && !syncScheduler!!.isShutdown) return
            val scheduler = Executors.newSingleThreadScheduledExecutor()
            scheduler.scheduleWithFixedDelay(
                { syncPolicyInBackground() },
                3L,
                BACKGROUND_SYNC_INTERVAL_SEC,
                TimeUnit.SECONDS,
            )
            syncScheduler = scheduler
        }
    }

    private fun stopBackgroundSyncScheduler() {
        synchronized(vpnLifecycleLock) {
            try {
                syncScheduler?.shutdownNow()
            } catch (_: Exception) {
            }
            syncScheduler = null
        }
    }

    private fun syncPolicyInBackground() {
        try {
            val prefs = ShomerPrefs(this)
            if (!prefs.isPaired) return

            val synced = ShomerApiClient.fetchPolicy(prefs.serverUrl, prefs.deviceToken)
            val prevBlocked = blockedDomains
            val prevAllowed = allowedDomains
            val prevVersion = lastAppliedPolicyVersion

            prefs.savePolicySync(synced)
            val newBlocked = synced.blockedDomains.toSet()
            val newAllowed = synced.allowedDomains.toSet()
            val newUpstreams = synced.upstreamDns.ifEmpty { ShomerPrefs.DEFAULT_UPSTREAM_DNS }

            val policyChanged =
                synced.policyVersion != prevVersion ||
                    newBlocked != prevBlocked ||
                    newAllowed != prevAllowed ||
                    newUpstreams != upstreamServers

            blockedDomains = newBlocked
            allowedDomains = newAllowed
            upstreamServers = newUpstreams
            lastAppliedPolicyVersion = synced.policyVersion

            if (policyChanged) {
                Log.i(
                    TAG,
                    "Background sync applied new policy v${synced.policyVersion} (${synced.policy.level}): " +
                        "${newBlocked.size} blocked, ${newAllowed.size} allowed",
                )
                if (isVpnActive) {
                    // Refresh TUN interface so Android immediately invalidates cached DNS entries
                    restartLocalDnsVpn()
                } else {
                    updateForegroundNotification()
                }
            }
        } catch (e: Exception) {
            Log.d(TAG, "Background sync skipped: ${e.message}")
        }
    }

    private fun reloadPolicyFromPrefs(): Boolean {
        val prefs = ShomerPrefs(this)
        val newBlocked = prefs.blockedDomains
        val newAllowed = prefs.allowedDomains
        val newUpstreams = prefs.upstreamDns
        val newVersion = prefs.policyVersion

        val changed =
            newVersion != lastAppliedPolicyVersion ||
                newBlocked != blockedDomains ||
                newAllowed != allowedDomains ||
                newUpstreams != upstreamServers

        blockedDomains = newBlocked
        allowedDomains = newAllowed
        upstreamServers = newUpstreams
        lastAppliedPolicyVersion = newVersion

        Log.i(
            TAG,
            "Loaded DNS policy v$newVersion: ${blockedDomains.size} blocked, ${allowedDomains.size} allowed",
        )
        return changed
    }

    private fun restartLocalDnsVpn() {
        synchronized(vpnLifecycleLock) {
            if (prepare(this) != null) return
            teardownVpn()
            startLocalDnsVpnInternal()
        }
    }

    private fun startLocalDnsVpn() {
        synchronized(vpnLifecycleLock) {
            if (running.get() && vpnInterface != null) {
                isVpnActive = true
                updateForegroundNotification()
                return
            }
            teardownVpn()
            startLocalDnsVpnInternal()
        }
    }

    private fun startLocalDnsVpnInternal() {
        try {
            val builder = Builder()
                .setSession("Shomer+ Protection")
                .setMtu(1500)
                .addAddress(VIRTUAL_VPN_ADDRESS, 32)
                .addDnsServer(VIRTUAL_DNS_SERVER)
                .addRoute(VIRTUAL_DNS_SERVER, 32)

            try {
                builder.addDisallowedApplication(packageName)
            } catch (e: Exception) {
                Log.w(TAG, "Could not disallow self package: ${e.message}")
            }

            val pfd = builder.establish()
            if (pfd == null) {
                Log.e(TAG, "VpnService.Builder.establish() returned null.")
                isVpnActive = false
                updateForegroundNotification()
                return
            }

            vpnInterface = pfd
            running.set(true)
            isVpnActive = true
            workerPool = Executors.newFixedThreadPool(8)

            updateForegroundNotification()

            val thread = Thread({ runPacketLoop(pfd) }, "ShomerDnsVpnLoop")
            thread.isDaemon = true
            readerThread = thread
            thread.start()

            Log.i(TAG, "Shomer+ Local DNS VPN started cleanly (${blockedDomains.size} blocked domains).")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to establish local DNS VPN: ${e.message}", e)
            teardownVpn()
        }
    }

    private fun runPacketLoop(pfd: ParcelFileDescriptor) {
        val input = FileInputStream(pfd.fileDescriptor)
        val output = FileOutputStream(pfd.fileDescriptor)
        val buffer = ByteArray(32767)

        while (running.get()) {
            val bytesRead = try {
                input.read(buffer)
            } catch (e: Exception) {
                if (running.get()) {
                    Log.w(TAG, "TUN read ended: ${e.message}")
                }
                break
            }
            if (bytesRead <= 0) continue

            val packetCopy = buffer.copyOf(bytesRead)
            val pool = workerPool ?: break
            try {
                pool.execute { handlePacket(packetCopy, bytesRead, output) }
            } catch (_: Exception) {
                break
            }
        }
    }

    private fun handlePacket(packet: ByteArray, length: Int, tunOut: FileOutputStream) {
        val req = DnsPacketProcessor.parseIpv4UdpDnsRequest(packet, length) ?: return

        val isBlocked = DnsPacketProcessor.shouldBlockDomain(
            rawDomain = req.qname,
            blockedDomains = blockedDomains,
            allowedDomains = allowedDomains,
        )

        val dnsResponse: ByteArray = if (isBlocked) {
            try {
                ShomerPrefs(this).incrementBlockedCount()
            } catch (_: Exception) {
            }
            DnsPacketProcessor.buildNxDomainDnsPayload(req.dnsPayload, req.questionEndOffset)
        } else {
            forwardDnsToUpstream(req.dnsPayload) ?: return
        }

        val responsePacket = DnsPacketProcessor.buildIpv4UdpResponsePacket(req, dnsResponse)
        synchronized(tunWriteLock) {
            if (!running.get()) return
            try {
                tunOut.write(responsePacket)
            } catch (e: Exception) {
                Log.w(TAG, "TUN write failed: ${e.message}")
            }
        }
    }

    private fun forwardDnsToUpstream(queryPayload: ByteArray): ByteArray? {
        val servers = upstreamServers.ifEmpty { ShomerPrefs.DEFAULT_UPSTREAM_DNS }
        for (serverIp in servers) {
            var socket: DatagramSocket? = null
            try {
                socket = DatagramSocket()
                if (!protect(socket)) {
                    Log.w(TAG, "protect(socket) returned false for upstream $serverIp")
                    continue
                }
                socket.soTimeout = UPSTREAM_TIMEOUT_MS
                val addr = InetAddress.getByName(serverIp)
                val sendPacket = DatagramPacket(queryPayload, queryPayload.size, addr, 53)
                socket.send(sendPacket)

                val recvBuf = ByteArray(4096)
                val recvPacket = DatagramPacket(recvBuf, recvBuf.size)
                socket.receive(recvPacket)
                return recvBuf.copyOf(recvPacket.length)
            } catch (_: Exception) {
                // Failover to next upstream DNS server
            } finally {
                try {
                    socket?.close()
                } catch (_: Exception) {
                }
            }
        }
        return null
    }

    private fun teardownVpn() {
        running.set(false)
        isVpnActive = false
        try {
            vpnInterface?.close()
        } catch (_: Exception) {
        }
        vpnInterface = null
        try {
            workerPool?.shutdownNow()
        } catch (_: Exception) {
        }
        workerPool = null
        try {
            readerThread?.interrupt()
        } catch (_: Exception) {
        }
        readerThread = null
    }

    private fun stopProtection() {
        stopBackgroundSyncScheduler()
        teardownVpn()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun startForegroundCompat(notification: Notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun updateForegroundNotification() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        manager.notify(NOTIFICATION_ID, buildNotification(vpnLive = isVpnActive))
    }

    private fun ensureNotificationChannel() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) == null) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Shomer+ Protection",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Active protection status for Shomer+"
            }
            manager.createNotificationChannel(channel)
        }
    }

    private fun formatLevelHe(level: String): String = when (level.lowercase()) {
        "kosher" -> "עסקי כשר"
        "strict" -> "ילדים מחמיר"
        "family" -> "משפחה מוגנת"
        "basic" -> "הגנה בסיסית"
        else -> "מותאם אישית"
    }

    private fun buildNotification(vpnLive: Boolean): Notification {
        val prefs = ShomerPrefs(this)
        val openAppIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pendingIntent = PendingIntent.getActivity(this, 0, openAppIntent, pendingFlags)

        val title = if (vpnLive) {
            if (prefs.isHebrew) {
                "שומר+ פעיל · ${formatLevelHe(prefs.policyLevel)}"
            } else {
                "Shomer+ Active · ${prefs.policyLevel.uppercase()}"
            }
        } else {
            if (prefs.isHebrew) {
                "שומר+ ממתין להפעלה"
            } else {
                "Shomer+ Waiting for Activation"
            }
        }

        val subtitle = if (vpnLive) {
            if (prefs.isHebrew) {
                "המכשיר מוגן ומתעדכן אוטומטית מהאתר"
            } else {
                "Device protected & auto-syncing from dashboard"
            }
        } else {
            if (prefs.isHebrew) {
                "פתח את שומר+ ולחץ «הפעל הגנה עכשיו»"
            } else {
                "Open Shomer+ and tap Activate Protection"
            }
        }

        return Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setOngoing(true)
            .setContentIntent(pendingIntent)
            .build()
    }
}
