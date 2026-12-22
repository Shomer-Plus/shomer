package org.shomer.android

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ProxyInfo
import android.net.Uri
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import org.shomer.protection.MainActivity
import org.shomer.protection.ShomerApiClient
import org.shomer.protection.ShomerPrefs
import java.io.ByteArrayOutputStream
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

/**
 * Shomer+ Hardened Dual-Stack (IPv4 + IPv6) Local DNS-Only VPN Service.
 *
 * HARDENING GUARANTEES:
 * 1. Dual-Stack IPv4 + IPv6 TUN DNS (`10.215.173.2/32` & `fd73:686f:6d65:72::2/128`) — eliminates
 *    IPv6 cellular/Wi-Fi DNS leaks on Israeli & global carriers.
 * 2. Sinkholes hardcoded public DNS/DoH IPs (`8.8.8.8`, `1.1.1.1`, `9.9.9.9`, etc.) while
 *    Shomer+'s own `protect()`ed upstream sockets (`1.1.1.3`, `94.140.14.15`, `185.228.168.168`)
 *    bypass TUN cleanly.
 * 3. Enforces local SafeSearch VIPs (Google, Bing, YouTube Restricted) + suppresses Type 64/65
 *    (SVCB/HTTPS) + clamps upstream DNS TTL to 30 seconds.
 * 4. 15-second background auto-sync with automatic TUN refresh + `vpnSessionId` write guard +
 *    bounded thread pool + `startForegroundCompat` on every start path.
 */
class ShomerVpnService : VpnService() {

    companion object {
        private const val TAG = "ShomerVpnService"
        private const val CHANNEL_ID = "shomer_protection_status"
        private const val NOTIFICATION_ID = 1001
        private const val ALERT_CHANNEL_ID = "shomer_protection_alerts"
        private const val ALERT_NOTIFICATION_ID = 1002

        private const val VIRTUAL_IPV4_ADDR = "10.215.173.1"
        private const val VIRTUAL_IPV4_DNS = "10.215.173.2"
        private const val VIRTUAL_IPV6_ADDR = "fd73:686f:6d65:72::1"
        private const val VIRTUAL_IPV6_DNS = "fd73:686f:6d65:72::2"

        private val VIRTUAL_IPV4_DNS_BYTES = byteArrayOf(10, 215.toByte(), 173.toByte(), 2)
        private val VIRTUAL_IPV6_DNS_BYTES = byteArrayOf(
            0xfd.toByte(), 0x73, 0x68, 0x6f, 0x6d, 0x65, 0x72, 0x00,
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x02,
        )

        // Sinkhole routes for hardcoded public DNS / DoH resolvers (never includes 1.1.1.3 / 94.140.14.15 / 185.228.168.168)
        private val SINKHOLE_PUBLIC_DNS_IPV4 = listOf(
            "8.8.8.8", "8.8.4.4",
            "1.1.1.1", "1.0.0.1", "1.1.1.2", "1.0.0.2",
            "104.16.248.249", "104.16.249.249", // Cloudflare DoH bootstrap IPs
            "9.9.9.9", "9.9.9.10", "9.9.9.11", "149.112.112.112", "149.112.112.10", "149.112.112.11",
            "208.67.222.222", "208.67.220.220",
            "94.140.14.14", "94.140.15.15", // AdGuard unfiltered
            "45.90.28.0", "45.90.30.0", // NextDNS
            "76.76.2.0", "194.242.2.2", "185.222.222.222", // ControlD / Mullvad / DNS.SB
        )
        private val SINKHOLE_PUBLIC_DNS_IPV6 = listOf(
            "2001:4860:4860::8888", "2001:4860:4860::8844",
            "2606:4700:4700::1111", "2606:4700:4700::1001",
            "2606:4700:4700::1112", "2606:4700:4700::1002",
            "2606:4700::6810:f8f9", "2606:4700::6810:f9f9", // Cloudflare DoH IPv6
            "2620:fe::fe", "2620:fe::9", "2620:fe::10", "2620:fe::11", // Quad9 IPv6
            "2620:119:35::35", "2620:119:53::53", // OpenDNS IPv6
            "2a10:50c0::ad1:ff", "2a10:50c0::ad2:ff", // AdGuard IPv6 unfiltered
            "2a07:a8c0::", "2a07:a8c1::", // NextDNS IPv6
        )

        private const val UPSTREAM_TIMEOUT_MS = 1500
        private const val CLOUD_DOH_TIMEOUT_MS = 2500
        private const val BACKGROUND_SYNC_INTERVAL_SEC = 15L
        private const val MAX_DNS_TTL_SECONDS = 10

        const val ACTION_START = "org.shomer.android.ACTION_START_PROTECTION"
        const val ACTION_STOP = "org.shomer.android.ACTION_STOP_PROTECTION"
        const val ACTION_RELOAD_POLICY = "org.shomer.android.ACTION_RELOAD_POLICY"
        const val RECOMMENDED_PRIVATE_DNS_HOST = "family.cloudflare-dns.com"

        @Volatile
        var isVpnActive: Boolean = false
            private set

        @Volatile
        var activeBlockedDomainCount: Int = 0
            private set

        private val totalDnsQueriesSeenCounter = AtomicLong(0L)
        val totalDnsQueriesSeen: Long
            get() = totalDnsQueriesSeenCounter.get()

        /** Posts a high-priority 1-tap restore alert whenever VPN is revoked or FGS start is blocked by Android 12-15. */
        fun showProtectionStoppedAlert(context: Context) {
            try {
                val manager = context.getSystemService(NotificationManager::class.java) ?: return
                if (manager.getNotificationChannel(ALERT_CHANNEL_ID) == null) {
                    val ch = NotificationChannel(
                        ALERT_CHANNEL_ID,
                        "Shomer+ Protection Alerts",
                        NotificationManager.IMPORTANCE_HIGH,
                    ).apply {
                        description = "Critical alerts when Shomer+ protection is interrupted"
                    }
                    manager.createNotificationChannel(ch)
                }
                val isHe = ShomerPrefs(context).isHebrew
                val openIntent = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                }
                val pi = PendingIntent.getActivity(
                    context,
                    ALERT_NOTIFICATION_ID,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                )
                val notif = Notification.Builder(context, ALERT_CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.ic_lock_lock)
                    .setContentTitle(if (isHe) "שומר+ · ההגנה הופסקה" else "Shomer+ · Protection Stopped")
                    .setContentText(if (isHe) "לחץ להפעלה מחדש של ההגנה במכשיר" else "Tap to restore device protection")
                    .setAutoCancel(true)
                    .setContentIntent(pi)
                    .build()
                manager.notify(ALERT_NOTIFICATION_ID, notif)
            } catch (_: Exception) {
            }
        }

        fun clearProtectionStoppedAlert(context: Context) {
            try {
                context.getSystemService(NotificationManager::class.java)?.cancel(ALERT_NOTIFICATION_ID)
            } catch (_: Exception) {
            }
        }
    }

    private val running = AtomicBoolean(false)
    private val blocklistSyncInProgress = AtomicBoolean(false)
    private val vpnSessionId = AtomicLong(0L)
    private val pendingBlockedDelta = AtomicInteger(0)
    private val tunWriteLock = Any()
    private val vpnLifecycleLock = Any()

    @Volatile
    private var vpnInterface: ParcelFileDescriptor? = null
    private var readerThread: Thread? = null
    private var workerPool: ExecutorService? = null
    private var syncScheduler: ScheduledExecutorService? = null
    private var localProxy: LocalFilteringProxy? = null
    private var nsfwClassifierHandle: OptionalTfliteNsfwClassifier.ClassifierHandle? = null
    private var nsfwVisionEngine: NsfwVisionEngine? = null
    private val localCaManager: LocalCaManager by lazy {
        LocalCaManager(java.io.File(filesDir, "shomer_ca"))
    }
    private val blocklistSyncManager: BlocklistSyncManager by lazy {
        BlocklistSyncManager(java.io.File(filesDir, "shomer_blocklists"))
    }

    @Volatile
    private var blockedDomains: Set<String> = emptySet()

    @Volatile
    private var allowedDomains: Set<String> = emptySet()

    @Volatile
    private var upstreamServers: List<String> = ShomerPrefs.DEFAULT_UPSTREAM_DNS

    @Volatile
    private var enforceSafeSearch: Boolean = true

    @Volatile
    private var allowlistOnly: Boolean = false

    @Volatile
    private var lastProgressiveUpdateCheckMs: Long = 0L

    @Volatile
    private var filteringMode: String = "local_on_device"

    @Volatile
    private var customProxyUrl: String = ""

    /** HTTP proxy actually attached to the live TUN (Gamban Pillar 1: [VpnHttpProxyPolicy.Decision.None] by default). */
    @Volatile
    private var appliedProxyDecision: VpnHttpProxyPolicy.Decision = VpnHttpProxyPolicy.Decision.None

    @Volatile
    private var serverBaseUrl: String = ShomerPrefs.DEFAULT_SERVER_URL

    @Volatile
    private var deviceToken: String = ""

    @Volatile
    private var criticalServerHost: String = "shomer-plus.onrender.com"

    @Volatile
    private var lastAppliedPolicyVersion: Int = -1

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Always satisfy Android 12-15 Foreground Service contract on every start path without crashing on FGS restriction
        ensureNotificationChannel()
        try {
            startForegroundCompat(buildNotification(vpnLive = isVpnActive))
        } catch (e: Exception) {
            Log.w(TAG, "Foreground service start blocked by OS: ${e.message}")
            if (ShomerPrefs(this).isPaired) {
                showProtectionStoppedAlert(this)
            }
            stopSelf()
            return START_NOT_STICKY
        }

        when (intent?.action) {
            ACTION_STOP -> {
                stopProtection()
                return START_NOT_STICKY
            }
            ACTION_RELOAD_POLICY -> {
                val needsTunRebuild = reloadPolicyFromPrefs()
                if (isVpnActive) {
                    if (needsTunRebuild) {
                        restartLocalDnsVpn()
                    } else {
                        clearProtectionStoppedAlert(this)
            updateForegroundNotification()
                    }
                }
                ensureBackgroundSyncScheduler()
                return START_STICKY
            }
        }

        reloadPolicyFromPrefs()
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

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Keep VPN protection alive when user swipes the app away from Recents (critical on Xiaomi/Poco MIUI/HyperOS)
        if (ShomerPrefs(this).isPaired && prepare(this) == null) {
            if (!isVpnActive) {
                startLocalDnsVpn()
            }
            try {
                val restartIntent = Intent(applicationContext, ShomerVpnService::class.java).apply {
                    action = ACTION_START
                }
                val pi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    PendingIntent.getForegroundService(
                        applicationContext,
                        1099,
                        restartIntent,
                        PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_IMMUTABLE,
                    )
                } else {
                    PendingIntent.getService(
                        applicationContext,
                        1099,
                        restartIntent,
                        PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_IMMUTABLE,
                    )
                }
                val am = getSystemService(Context.ALARM_SERVICE) as? AlarmManager
                am?.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + 1200L, pi)
            } catch (_: Exception) {
                // Best-effort OEM process-kill recovery
            }
        }
        super.onTaskRemoved(rootIntent)
    }

    override fun onRevoke() {
        Log.w(TAG, "VPN permission revoked by system/user — tearing down cleanly.")
        val wasPaired = ShomerPrefs(this).isPaired
        flushBlockedCounter()
        stopProtection()
        if (wasPaired) {
            showProtectionStoppedAlert(this)
        }
        super.onRevoke()
    }

    override fun onDestroy() {
        flushBlockedCounter()
        stopBackgroundSyncScheduler()
        teardownVpn()
        try { nsfwVisionEngine?.close() } catch (_: Exception) {}
        nsfwVisionEngine = null
        try { nsfwClassifierHandle?.close() } catch (_: Exception) {}
        nsfwClassifierHandle = null
        super.onDestroy()
    }

    private fun ensureBackgroundSyncScheduler() {
        synchronized(vpnLifecycleLock) {
            if (syncScheduler != null && !syncScheduler!!.isShutdown) return
            val scheduler = Executors.newSingleThreadScheduledExecutor()
            scheduler.scheduleWithFixedDelay(
                { syncPolicyInBackground() },
                0L,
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

    private fun flushBlockedCounter() {
        val delta = pendingBlockedDelta.getAndSet(0)
        if (delta > 0) {
            try {
                val prefs = ShomerPrefs(this)
                prefs.blockedCount = prefs.blockedCount + delta
            } catch (_: Exception) {
            }
        }
    }

    private fun syncPolicyInBackground() {
        flushBlockedCounter()
        try {
            val prefs = ShomerPrefs(this)
            if (!prefs.isPaired) return

            val synced = ShomerApiClient.fetchPolicy(prefs.serverUrl, prefs.deviceToken)
            val prevBlocked = blockedDomains
            val prevAllowed = allowedDomains
            val prevSafeSearch = enforceSafeSearch
            val prevAllowlistOnly = allowlistOnly
            val prevFilteringMode = filteringMode
            val prevCustomProxyUrl = customProxyUrl
            val prevVersion = lastAppliedPolicyVersion

            prefs.savePolicySync(synced)
            val rawBlocked = DnsPacketProcessor.normalizeDomainSet(synced.blockedDomains.toSet())
            val offlineGambling = if (synced.policy.level.lowercase() in setOf("kosher", "strict", "family")) {
                GamblingGuardCatalog.OFFLINE_GAMBLING_DOMAINS
            } else {
                emptySet()
            }
            val newBlocked = (if (synced.policy.enforceSafeSearch || !synced.policy.level.equals("custom", true)) {
                rawBlocked + DnsPacketProcessor.GOOGLE_AD_AND_SHOPPING_DOMAINS
            } else {
                rawBlocked
            }) + offlineGambling
            val newAllowed = DnsPacketProcessor.normalizeDomainSet(synced.allowedDomains.toSet())
            val newUpstreams = synced.upstreamDns.ifEmpty { ShomerPrefs.DEFAULT_UPSTREAM_DNS }
            val newSafeSearch = synced.policy.enforceSafeSearch
            val newAllowlistOnly = synced.allowlistOnly && newAllowed.isNotEmpty()
            val newFilteringMode = synced.policy.filteringMode
            val newCustomProxyUrl = synced.policy.customProxyUrl ?: ""

            val tunConfigChanged = VpnHttpProxyPolicy.requiresTunRebuild(
                previous = appliedProxyDecision,
                next = desiredProxyDecision(newFilteringMode, newCustomProxyUrl),
            )

            val policyChanged =
                synced.policyVersion != prevVersion ||
                    newBlocked != prevBlocked ||
                    newAllowed != prevAllowed ||
                    newSafeSearch != prevSafeSearch ||
                    newAllowlistOnly != prevAllowlistOnly ||
                    newFilteringMode != prevFilteringMode ||
                    newCustomProxyUrl != prevCustomProxyUrl ||
                    newUpstreams != upstreamServers

            blockedDomains = newBlocked
            activeBlockedDomainCount = newBlocked.size + blocklistSyncManager.domainCount()
            allowedDomains = newAllowed
            upstreamServers = newUpstreams
            enforceSafeSearch = newSafeSearch
            allowlistOnly = newAllowlistOnly
            filteringMode = newFilteringMode
            customProxyUrl = newCustomProxyUrl
            serverBaseUrl = ShomerApiClient.normalizeBaseUrl(prefs.serverUrl)
            deviceToken = prefs.deviceToken
            criticalServerHost = extractHost(prefs.serverUrl)
            lastAppliedPolicyVersion = synced.policyVersion

            if (policyChanged) {
                Log.i(
                    TAG,
                    "Background sync atomically applied policy v${synced.policyVersion} (${synced.policy.level}): " +
                        "${newBlocked.size} blocked, safeSearch=$newSafeSearch, mode=$newFilteringMode",
                )
                DeviceOwnerHardening.applyHardening(
                    context = this,
                    lockFactoryReset = synced.policy.lockMode != "unlocked" && !synced.policy.allowRemoteUninstall,
                )
                DeviceOwnerHardening.applyAppPolicy(
                    context = this,
                    level = synced.policy.level,
                    hideAppStore = synced.policy.hideAppStore,
                    blockedAppPackages = synced.blockedAppPackages.toSet(),
                    allowedAppPackages = synced.allowedAppPackages.toSet(),
                )
                DeviceOwnerHardening.applyChromeManagedPolicy(
                    context = this,
                    level = synced.policy.level,
                    enforceSafeSearch = synced.policy.enforceSafeSearch,
                    blockImages = synced.policy.blockGoogleImages,
                    blockVideos = synced.blockGoogleVideos,
                    blockShopping = synced.blockGoogleShopping,
                    blockAiMode = synced.blockGoogleAiMode,
                )
                // ADR-0024: Zero-gap atomic policy swap — NEVER tear down TUN on normal policy sync!
                // Only rebuild TUN when Android 10+ HTTP Proxy config itself changed.
                if (isVpnActive && tunConfigChanged) {
                    restartLocalDnsVpn()
                } else {
                    if (isVpnActive) clearProtectionStoppedAlert(this)
                    updateForegroundNotification()
                }
            }

            val nowMs = System.currentTimeMillis()

            // ADR-0032 Phase 1 (Issue #170): Periodically sync nightly HaGeZi/OISD packs from blocklists-latest
            if (blocklistSyncManager.shouldSync(nowMs) && blocklistSyncInProgress.compareAndSet(false, true)) {
                val categories = BlocklistSyncManager.categoriesForPolicyLevel(
                    level = synced.policy.level,
                    blockAds = synced.policy.enforceSafeSearch || !synced.policy.level.equals("custom", true),
                )
                Thread({
                    try {
                        val res = blocklistSyncManager.syncNow(enabledCategories = categories)
                        if (res.success) {
                            activeBlockedDomainCount = blockedDomains.size + res.loadedDomains
                            Log.i(
                                TAG,
                                "BlocklistSyncManager loaded ${res.loadedDomains} offline domains (${res.loadedPacks} packs, ${res.cacheHits} cached)",
                            )
                        }
                    } catch (t: Throwable) {
                        Log.w(TAG, "Blocklist pack sync aborted safely: ${t.javaClass.simpleName}: ${t.message}")
                    } finally {
                        blocklistSyncInProgress.set(false)
                    }
                }, "ShomerBlocklistSync").apply {
                    isDaemon = true
                    start()
                }
            }

            // ADR-0029: Progressive app-update check every 15 minutes even when user never opens UI
            if (ProgressiveSyncPolicy.shouldRunUpdateCheck(lastProgressiveUpdateCheckMs, nowMs)) {
                lastProgressiveUpdateCheckMs = nowMs
                try {
                    val manifest = ShomerApiClient.fetchAndroidUpdateManifest(prefs.serverUrl)
                    if (manifest != null) {
                        val decision = AppUpdateEvaluator.evaluate(
                            currentVersionCode = org.shomer.protection.BuildConfig.VERSION_CODE,
                            isEnterpriseFlavor = org.shomer.protection.BuildConfig.HAS_CHANNEL_GUARD,
                            manifest = manifest,
                        )
                        org.shomer.protection.InAppUpdateInstaller.notifyUpdateAvailableIfNew(
                            context = this,
                            prefs = prefs,
                            decision = decision,
                            isHe = prefs.isHebrew,
                        )
                    }
                } catch (_: Exception) {
                }
            }
        } catch (e: Exception) {
            Log.d(TAG, "Background sync skipped: ${e.message}")
        }
    }

    private fun reloadPolicyFromPrefs(): Boolean {
        val prefs = ShomerPrefs(this)
        val storedBlocked = DnsPacketProcessor.normalizeDomainSet(prefs.blockedDomains)
        val baseBlocked = if (storedBlocked.isNotEmpty()) {
            storedBlocked
        } else {
            defaultFallbackBlocklistForLevel(prefs.policyLevel)
        }
        val offlineGambling = if (prefs.policyLevel.lowercase() in setOf("kosher", "strict", "family")) {
            GamblingGuardCatalog.OFFLINE_GAMBLING_DOMAINS
        } else {
            emptySet()
        }
        val newBlocked = (if (prefs.enforceSafeSearch || !prefs.policyLevel.equals("custom", true)) {
            baseBlocked + DnsPacketProcessor.GOOGLE_AD_AND_SHOPPING_DOMAINS
        } else {
            baseBlocked
        }) + offlineGambling
        val newAllowed = DnsPacketProcessor.normalizeDomainSet(prefs.allowedDomains)
        val newUpstreams = prefs.upstreamDns
        val newSafeSearch = prefs.enforceSafeSearch
        val newAllowlistOnly = prefs.allowlistOnly && newAllowed.isNotEmpty()
        val newFilteringMode = prefs.filteringMode
        val newCustomProxyUrl = prefs.customProxyUrl
        val newVersion = prefs.policyVersion

        // Gamban Pillar 1: rebuild TUN only when the attached HTTP proxy itself must change.
        val tunConfigChanged = VpnHttpProxyPolicy.requiresTunRebuild(
            previous = appliedProxyDecision,
            next = desiredProxyDecision(newFilteringMode, newCustomProxyUrl),
        )

        if (blocklistSyncManager.domainCount() == 0) {
            try {
                val cats = BlocklistSyncManager.categoriesForPolicyLevel(
                    level = prefs.policyLevel,
                    blockAds = prefs.enforceSafeSearch || !prefs.policyLevel.equals("custom", true),
                )
                blocklistSyncManager.loadFromDiskCache(enabledCategories = cats)
            } catch (_: Exception) {
            }
        }

        blockedDomains = newBlocked
        activeBlockedDomainCount = newBlocked.size + blocklistSyncManager.domainCount()
        allowedDomains = newAllowed
        upstreamServers = newUpstreams
        enforceSafeSearch = newSafeSearch
        allowlistOnly = newAllowlistOnly
        filteringMode = newFilteringMode
        customProxyUrl = newCustomProxyUrl
        serverBaseUrl = ShomerApiClient.normalizeBaseUrl(prefs.serverUrl)
        deviceToken = prefs.deviceToken
        criticalServerHost = extractHost(prefs.serverUrl)
        lastAppliedPolicyVersion = newVersion
        return tunConfigChanged
    }

    /**
     * Gamban 3-Pillar (Pillar 1): clean DNS-only VPN by default — ZERO TLS interception, so Chrome
     * never shows "Your connection is not private". The on-device MITM proxy is opt-in only
     * (`filteringMode == "local_https_proxy"` + trusted local CA).
     */
    private fun desiredProxyDecision(mode: String, proxyUrl: String): VpnHttpProxyPolicy.Decision {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return VpnHttpProxyPolicy.Decision.None
        val wantsLocalMitm = VpnHttpProxyPolicy.normalizeMode(mode) == VpnHttpProxyPolicy.MODE_LOCAL_HTTPS_PROXY
        val caTrusted = wantsLocalMitm && try {
            localCaManager.isInstalledInAndroidTrustStore()
        } catch (_: Exception) {
            false
        }
        return VpnHttpProxyPolicy.decide(
            filteringMode = mode,
            customProxyUrl = proxyUrl,
            localCaTrusted = caTrusted,
        )
    }

    private fun extractHost(url: String): String {
        return try {
            Uri.parse(url).host?.lowercase()?.takeIf { it.isNotBlank() } ?: "shomer-plus.onrender.com"
        } catch (_: Exception) {
            "shomer-plus.onrender.com"
        }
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
                clearProtectionStoppedAlert(this)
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
                // Dual-stack IPv4 + IPv6 local DNS (eliminates IPv6 cellular/Wi-Fi DNS leaks)
                .addAddress(VIRTUAL_IPV4_ADDR, 32)
                .addDnsServer(VIRTUAL_IPV4_DNS)
                .addRoute(VIRTUAL_IPV4_DNS, 32)
                .addAddress(VIRTUAL_IPV6_ADDR, 128)
                .addDnsServer(VIRTUAL_IPV6_DNS)
                .addRoute(VIRTUAL_IPV6_DNS, 128)

            // Sinkhole hardcoded public DNS/DoH resolver IPs so bypass attempts are dropped
            for (ip in SINKHOLE_PUBLIC_DNS_IPV4) {
                try { builder.addRoute(ip, 32) } catch (_: Exception) {}
            }
            for (ip6 in SINKHOLE_PUBLIC_DNS_IPV6) {
                try { builder.addRoute(ip6, 128) } catch (_: Exception) {}
            }

            var attachedProxy: VpnHttpProxyPolicy.Decision = VpnHttpProxyPolicy.Decision.None
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                // Do NOT call builder.setMetered(false) — preserve OS cellular meteredness so 5G/LTE data is not drained.
                // Gamban 3-Pillar (Pillar 1): NO HTTP proxy by default on local_on_device /
                // cloud_zero_log_doh -> every allowed site keeps its REAL certificate (zero
                // "Your connection is not private" in Chrome). Proxies are explicit opt-in only.
                when (val decision = desiredProxyDecision(filteringMode, customProxyUrl)) {
                    is VpnHttpProxyPolicy.Decision.RemoteProxy -> {
                        try {
                            builder.setHttpProxy(ProxyInfo.buildDirectProxy(decision.host, decision.port))
                            attachedProxy = decision
                            Log.i(TAG, "Wired opt-in Remote Deep Proxy: ${decision.host}:${decision.port}")
                        } catch (e: Exception) {
                            Log.w(TAG, "Skipping invalid customProxyUrl: ${e.message}")
                        }
                    }
                    VpnHttpProxyPolicy.Decision.LocalMitmProxy -> {
                        ensureLocalProxyStarted()
                        if (localProxy?.isRunning == true) {
                            builder.setHttpProxy(
                                ProxyInfo.buildDirectProxy(
                                    LocalFilteringProxy.PROXY_HOST,
                                    LocalFilteringProxy.PROXY_PORT,
                                ),
                            )
                            attachedProxy = decision
                            Log.i(TAG, "Wired opt-in On-Device HTTPS Proxy (127.0.0.1:${LocalFilteringProxy.PROXY_PORT})")
                        }
                    }
                    VpnHttpProxyPolicy.Decision.None -> {
                        Log.i(TAG, "Clean DNS-only VPN (mode=$filteringMode): zero TLS interception")
                    }
                }
            }
            appliedProxyDecision = attachedProxy

            try {
                builder.addDisallowedApplication(packageName)
            } catch (e: Exception) {
                Log.w(TAG, "Could not disallow self package: ${e.message}")
            }

            val pfd = builder.establish()
            if (pfd == null) {
                Log.e(TAG, "VpnService.Builder.establish() returned null.")
                isVpnActive = false
                if (ShomerPrefs(this).isPaired) showProtectionStoppedAlert(this)
                updateForegroundNotification()
                return
            }

            val session = vpnSessionId.incrementAndGet()
            vpnInterface = pfd
            running.set(true)
            isVpnActive = true
            workerPool = ThreadPoolExecutor(
                8,
                24,
                30L,
                TimeUnit.SECONDS,
                ArrayBlockingQueue(256),
                ThreadPoolExecutor.DiscardOldestPolicy(),
            )

            clearProtectionStoppedAlert(this)
            updateForegroundNotification()

            val thread = Thread({ runPacketLoop(pfd, session) }, "ShomerDnsVpnLoop-$session")
            thread.isDaemon = true
            readerThread = thread
            thread.start()

            Log.i(
                TAG,
                "Shomer+ Dual-Stack DNS VPN active (session=$session, blocked=${blockedDomains.size}, safeSearch=$enforceSafeSearch)",
            )
        } catch (e: Exception) {
            Log.e(TAG, "Failed to establish local DNS VPN: ${e.message}", e)
            teardownVpn()
        }
    }

    private fun runPacketLoop(pfd: ParcelFileDescriptor, sessionId: Long) {
        val input = FileInputStream(pfd.fileDescriptor)
        val output = FileOutputStream(pfd.fileDescriptor)
        val buffer = ByteArray(32767)

        while (running.get() && vpnSessionId.get() == sessionId) {
            val bytesRead = try {
                input.read(buffer)
            } catch (e: Exception) {
                if (running.get() && vpnSessionId.get() == sessionId) {
                    Log.w(TAG, "TUN read ended: ${e.message}")
                }
                break
            }
            if (bytesRead <= 0) continue

            val packetCopy = buffer.copyOf(bytesRead)
            val pool = workerPool ?: break
            try {
                pool.execute { handlePacket(packetCopy, bytesRead, output, sessionId) }
            } catch (_: Exception) {
                break
            }
        }
    }

    private fun handlePacket(
        packet: ByteArray,
        length: Int,
        tunOut: FileOutputStream,
        sessionId: Long,
    ) {
        // ADR-0032 Slice 4: Drop QUIC (UDP 443) and DoT/DoQ (TCP/UDP 853) bypass packets immediately
        if (AntiBypassPacketInspector.inspectIpPacket(packet, length) != AntiBypassPacketInspector.PacketAction.ALLOW) {
            pendingBlockedDelta.incrementAndGet()
            return
        }

        val req = DnsPacketProcessor.parseUdpDnsRequest(packet, length) ?: return

        // Drop sinkholed public DNS bypass attempts (only answer queries aimed at our virtual DNS IPs)
        val isToVirtualDns = if (req.isIpv6) {
            req.dstIp.contentEquals(VIRTUAL_IPV6_DNS_BYTES)
        } else {
            req.dstIp.contentEquals(VIRTUAL_IPV4_DNS_BYTES)
        }
        if (!isToVirtualDns) return

        totalDnsQueriesSeenCounter.incrementAndGet()

        val isBlocked = DnsPacketProcessor.shouldBlockDomain(
            rawDomain = req.qname,
            normalizedBlocked = blockedDomains,
            normalizedAllowed = allowedDomains,
            criticalServerHost = criticalServerHost,
            allowlistOnly = allowlistOnly,
        ) || (
            !allowlistOnly && blocklistSyncManager.shouldBlockDomain(
                rawDomain = req.qname,
                normalizedAllowed = allowedDomains,
                criticalServerHost = criticalServerHost,
            )
            )

        val dnsResponse: ByteArray = if (isBlocked) {
            pendingBlockedDelta.incrementAndGet()
            DnsPacketProcessor.buildNxDomainDnsPayload(req.dnsPayload, req.questionEndOffset)
        } else {
            val safeSearchPayload = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(
                req = req,
                enforceSafeSearch = enforceSafeSearch,
                ttlSeconds = MAX_DNS_TTL_SECONDS,
            )
            if (safeSearchPayload != null) {
                safeSearchPayload
            } else {
                val upstream = forwardDnsToUpstream(req.dnsPayload) ?: return
                DnsPacketProcessor.clampDnsResponseTtl(upstream, MAX_DNS_TTL_SECONDS)
            }
        }

        // Prevent >1500 MTU silent kernel drops on oversized DNS responses: return valid TC=1 instead of hanging!
        val wireResponse = if (dnsResponse.size > 1440) {
            DnsPacketProcessor.buildTruncatedDnsPayload(req.dnsPayload, req.questionEndOffset)
        } else {
            dnsResponse
        }

        val responsePacket = DnsPacketProcessor.buildUdpResponsePacket(req, wireResponse)
        synchronized(tunWriteLock) {
            if (!running.get() || vpnSessionId.get() != sessionId) return
            try {
                tunOut.write(responsePacket)
            } catch (e: Exception) {
                Log.w(TAG, "TUN write failed: ${e.message}")
            }
        }
    }

    private fun forwardDnsToUpstream(queryPayload: ByteArray): ByteArray? {
        // Mode B (ADR-0021): Zero-Log Cloud DoH via /api/doh/<token> with automatic UDP failover
        if (filteringMode == "cloud_zero_log_doh" && deviceToken.isNotBlank()) {
            val cloudReply = forwardDnsViaCloudDoh(queryPayload)
            if (cloudReply != null) return cloudReply
        }

        val servers = upstreamServers.ifEmpty { ShomerPrefs.DEFAULT_UPSTREAM_DNS }
        for (serverIp in servers) {
            var socket: DatagramSocket? = null
            try {
                socket = DatagramSocket()
                if (!protect(socket)) continue
                socket.soTimeout = UPSTREAM_TIMEOUT_MS
                val addr = InetAddress.getByName(serverIp)
                socket.send(DatagramPacket(queryPayload, queryPayload.size, addr, 53))

                val recvBuf = ByteArray(2048)
                val recvPacket = DatagramPacket(recvBuf, recvBuf.size)
                socket.receive(recvPacket)
                return recvBuf.copyOf(recvPacket.length)
            } catch (_: Exception) {
                // Failover to next family-safe upstream
            } finally {
                try { socket?.close() } catch (_: Exception) {}
            }
        }
        return null
    }

    /**
     * RFC 8484 DNS-over-HTTPS query to Shomer+ Zero-Log Cloud DoH.
     * Because this app package is excluded via `addDisallowedApplication(packageName)`,
     * HTTPS traffic bypasses the TUN cleanly without routing loops.
     */
    private fun forwardDnsViaCloudDoh(queryPayload: ByteArray): ByteArray? {
        val token = deviceToken
        val base = serverBaseUrl
        if (token.isBlank() || base.isBlank()) return null
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL("$base/api/doh/$token").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = CLOUD_DOH_TIMEOUT_MS
                readTimeout = CLOUD_DOH_TIMEOUT_MS
                useCaches = false
                doOutput = true
                setRequestProperty("Content-Type", "application/dns-message")
                setRequestProperty("Accept", "application/dns-message")
            }
            conn.outputStream.use { out ->
                out.write(queryPayload)
                out.flush()
            }
            if (conn.responseCode != 200) return null
            val bytes = conn.inputStream.use { input ->
                val baos = ByteArrayOutputStream()
                val buf = ByteArray(1024)
                var n = input.read(buf)
                while (n != -1) {
                    baos.write(buf, 0, n)
                    if (baos.size() > 4096) break
                    n = input.read(buf)
                }
                baos.toByteArray()
            }
            if (bytes.size >= 12) bytes else null
        } catch (_: Exception) {
            null
        } finally {
            try { conn?.disconnect() } catch (_: Exception) {}
        }
    }

    private fun ensureLocalProxyStarted() {
        if (localProxy?.isRunning == true) return
        val visionEngine = nsfwVisionEngine ?: run {
            val handle = OptionalTfliteNsfwClassifier.createWithBackend(applicationContext)
            nsfwClassifierHandle = handle
            NsfwVisionEngine(classifier = handle.classifier).also { nsfwVisionEngine = it }
        }
        val proxy = LocalFilteringProxy(
            caManager = localCaManager,
            configProvider = {
                val p = ShomerPrefs(this)
                val lvl = p.policyLevel.lowercase()
                val isStrictOrKosher = lvl == "kosher" || lvl == "strict"
                HtmlDomSanitizer.Config(
                    blockImages = p.blockGoogleImages || isStrictOrKosher,
                    blockVideos = p.blockGoogleVideos || isStrictOrKosher,
                    blockNews = p.blockGoogleNews || lvl == "kosher",
                    blockAiMode = p.blockGoogleAiMode || isStrictOrKosher,
                    blockShopping = p.blockGoogleShopping,
                    blockAds = enforceSafeSearch || lvl != "custom",
                    allowlistOnly = allowlistOnly,
                    blockedDomains = blockedDomains,
                    allowedDomains = allowedDomains,
                    criticalServerHost = criticalServerHost,
                )
            },
            isCaTrustedProvider = { localCaManager.isInstalledInAndroidTrustStore() },
            isHebrewProvider = { ShomerPrefs(this).isHebrew },
            onBlockedEvent = { pendingBlockedDelta.incrementAndGet() },
            nsfwVisionEngine = visionEngine,
            nsfwTierProvider = { NsfwVisionGuard.tierForPolicyLevel(ShomerPrefs(this).policyLevel) },
        )
        if (proxy.start()) {
            localProxy = proxy
        }
    }

    private fun teardownVpn() {
        running.set(false)
        isVpnActive = false
        vpnSessionId.incrementAndGet()
        try { localProxy?.stop() } catch (_: Exception) {}
        localProxy = null
        appliedProxyDecision = VpnHttpProxyPolicy.Decision.None
        try { vpnInterface?.close() } catch (_: Exception) {}
        vpnInterface = null
        try { workerPool?.shutdownNow() } catch (_: Exception) {}
        workerPool = null
        try { readerThread?.interrupt() } catch (_: Exception) {}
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

    private fun defaultFallbackBlocklistForLevel(level: String): Set<String> {
        val base = mutableSetOf(
            "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "onlyfans.com",
            "use-application-dns.net", "mask.icloud.com", "dns.google", "one.one.one.one",
            "cloudflare-dns.com", "chrome.cloudflare-dns.com",
        )
        base.addAll(DnsPacketProcessor.GOOGLE_AD_AND_SHOPPING_DOMAINS)
        val lvl = level.trim().lowercase()
        if (lvl == "kosher" || lvl == "strict") {
            base.addAll(
                listOf(
                    "tiktok.com", "tiktokv.com", "tiktokcdn.com", "byteoversea.com",
                    "instagram.com", "cdninstagram.com", "facebook.com", "fbcdn.net",
                    "youtube.com", "m.youtube.com", "youtu.be", "googlevideo.com",
                    "youtubei.googleapis.com", "ytimg.com", "twitter.com", "x.com",
                    "snapchat.com", "reddit.com", "telegram.org", "t.me", "discord.com",
                ),
            )
        }
        return base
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
            if (prefs.isHebrew) "שומר+ · מוגן" else "Shomer+ · Protected"
        } else {
            if (prefs.isHebrew) "שומר+ · ממתין להפעלה" else "Shomer+ · Waiting"
        }

        val subtitle = if (vpnLive) {
            if (prefs.isHebrew) formatLevelHe(prefs.policyLevel) else prefs.policyLevel.replaceFirstChar { it.uppercase() }
        } else {
            if (prefs.isHebrew) "לחץ להפעלת ההגנה" else "Tap to activate protection"
        }

        val actionLabel = if (prefs.isHebrew) "ניהול" else "Manage"
        val manageAction = Notification.Action.Builder(
            null,
            actionLabel,
            pendingIntent,
        ).build()

        return Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(org.shomer.protection.R.drawable.ic_launcher_foreground)
            .setColor(0xFF059669.toInt())
            .setContentTitle(title)
            .setContentText(subtitle)
            .setCategory(Notification.CATEGORY_STATUS)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setShowWhen(false)
            .setOngoing(true)
            .addAction(manageAction)
            .setContentIntent(pendingIntent)
            .build()
    }
}
