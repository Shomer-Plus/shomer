package org.shomer.protection

import android.Manifest
import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.text.InputType
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import org.json.JSONObject
import org.shomer.android.AppLockPermissionGuidance
import org.shomer.android.AppUpdateEvaluator
import org.shomer.android.ChannelGuardService
import org.shomer.android.DeviceOwnerHardening
import org.shomer.android.ShomerAdminReceiver
import org.shomer.android.LocalCaManager
import org.shomer.android.ProminentDisclosurePolicy
import org.shomer.android.ProtectionChecklist
import org.shomer.android.ShomerVpnService
import org.shomer.android.VpnHttpProxyPolicy
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    companion object {
        private const val REQ_POST_NOTIFICATIONS = 2001
        private const val REQ_VPN_PREPARE = 2002
        private const val SYNC_INTERVAL_MS = 60_000L
        const val EXTRA_OPEN_UNLOCK_REQUEST = "extra_open_unlock_request"
        const val EXTRA_UNLOCK_TARGET_PACKAGE = "extra_unlock_target_package"
    }

    private lateinit var prefs: ShomerPrefs
    private val ioExecutor: ExecutorService = Executors.newFixedThreadPool(2)
    private val updateExecutor: ExecutorService = Executors.newFixedThreadPool(2)
    private val mainHandler = Handler(Looper.getMainLooper())

    private lateinit var rootScroll: ScrollView
    private lateinit var rootContainer: LinearLayout
    private var activeAuthBtn: TextView? = null
    private var syncBtnView: View? = null
    private var unlockBtnView: View? = null
    private var modePillView: TextView? = null
    private var isBusy: Boolean = false
    private var pendingManualSync: Boolean = false
    private var pairingTab: Int = 1 // 1 = Account Sign In (default, matches Web), 0 = Pairing Code
    private var showAdvancedServer: Boolean = false
    private var showMoreOptions: Boolean = false
    private var showAllSetupSteps: Boolean = false
    private var pendingUpdate: AppUpdateEvaluator.Decision? = null
    private var updateModal: InAppUpdateModal? = null
    private var dismissedOptionalUpdateCode: Int = 0
    private var isDownloadingUpdate: Boolean = false
    private var openedBatterySettings: Boolean = false
    @Volatile
    private var cachedCaInstalled: Boolean = false
    @Volatile
    private var initialCaCheckDone: Boolean = false
    private var isInitializingProtection: Boolean = false
    private var initStartedAtMs: Long = 0L
    private val localCaManager: LocalCaManager by lazy {
        LocalCaManager(java.io.File(filesDir, "shomer_ca"))
    }

    private val initStatusPollRunnable = object : Runnable {
        override fun run() {
            if (!isInitializingProtection) return
            val elapsed = System.currentTimeMillis() - initStartedAtMs
            val vpnReady = ShomerVpnService.isVpnActive
            if ((vpnReady && initialCaCheckDone) || elapsed >= 1_200L) {
                isInitializingProtection = false
                renderScreen()
                return
            }
            mainHandler.postDelayed(this, 120L)
        }
    }

    private val isHe: Boolean
        get() = prefs.isHebrew

    private fun t(he: String, en: String): String = if (isHe) he else en

    private val periodicSyncRunnable = object : Runnable {
        override fun run() {
            if (prefs.isPaired && !isBusy) {
                syncPolicy(silent = true)
            }
            mainHandler.postDelayed(this, SYNC_INTERVAL_MS)
        }
    }

    private val debugProvisioningWatcher = object : Runnable {
        override fun run() {
            if (!BuildConfig.DEBUG || prefs.isPaired) return
            if (prefs.reloadFromDiskForDebugProvisioning(this@MainActivity)) {
                applyPairedStartup()
                renderScreen()
                return
            }
            mainHandler.postDelayed(this, 1_000L)
        }
    }

    private data class Palette(
        val isDark: Boolean,
        val bg: Int,
        val card: Int,
        val cardSubtle: Int,
        val border: Int,
        val borderStrong: Int,
        val inputBg: Int,
        val textPrimary: Int,
        val textMuted: Int,
        val textDim: Int,
        val brand: Int,
        val brandLime: Int,
        val brandSoft: Int,
        val primaryBtnBg: Int,
        val primaryBtnText: Int,
        val secondaryBtnBg: Int,
        val secondaryBtnText: Int,
        val dangerBg: Int,
        val dangerBorder: Int,
        val dangerText: Int,
    )

    private fun palette(): Palette {
        val nightMode = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        val isDark = nightMode == Configuration.UI_MODE_NIGHT_YES
        return if (isDark) {
            Palette(
                isDark = true,
                bg = Color.parseColor("#070A0D"),
                card = Color.parseColor("#0E1318"),
                cardSubtle = Color.parseColor("#141B23"),
                border = Color.parseColor("#1E2936"),
                borderStrong = Color.parseColor("#2B3A4B"),
                inputBg = Color.parseColor("#0A0E12"),
                textPrimary = Color.parseColor("#F8FAFC"),
                textMuted = Color.parseColor("#94A3B8"),
                textDim = Color.parseColor("#64748B"),
                brand = Color.parseColor("#10B981"),
                brandLime = Color.parseColor("#A3E635"),
                brandSoft = Color.parseColor("#0A2920"),
                primaryBtnBg = Color.parseColor("#F8FAFC"),
                primaryBtnText = Color.parseColor("#070A0D"),
                secondaryBtnBg = Color.parseColor("#141B23"),
                secondaryBtnText = Color.parseColor("#E2E8F0"),
                dangerBg = Color.parseColor("#2A1215"),
                dangerBorder = Color.parseColor("#7F1D1D"),
                dangerText = Color.parseColor("#FCA5A5"),
            )
        } else {
            Palette(
                isDark = false,
                bg = Color.parseColor("#F8FAFC"),
                card = Color.parseColor("#FFFFFF"),
                cardSubtle = Color.parseColor("#F1F5F9"),
                border = Color.parseColor("#E2E8F0"),
                borderStrong = Color.parseColor("#CBD5E1"),
                inputBg = Color.parseColor("#FFFFFF"),
                textPrimary = Color.parseColor("#0F172A"),
                textMuted = Color.parseColor("#475569"),
                textDim = Color.parseColor("#64748B"),
                brand = Color.parseColor("#059669"),
                brandLime = Color.parseColor("#65A30D"),
                brandSoft = Color.parseColor("#ECFDF5"),
                primaryBtnBg = Color.parseColor("#0F172A"),
                primaryBtnText = Color.parseColor("#FFFFFF"),
                secondaryBtnBg = Color.parseColor("#F1F5F9"),
                secondaryBtnText = Color.parseColor("#0F172A"),
                dangerBg = Color.parseColor("#FEF2F2"),
                dangerBorder = Color.parseColor("#FECACA"),
                dangerText = Color.parseColor("#B91C1C"),
            )
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        supportActionBar?.hide()
        prefs = ShomerPrefs(this)

        rootScroll = ScrollView(this).apply {
            isFillViewport = true
            fitsSystemWindows = true
        }
        rootContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = dp(20)
            setPadding(pad, dp(20), pad, dp(36))
        }
        rootScroll.addView(rootContainer)
        setContentView(rootScroll)

        requestNotificationPermissionIfNeeded()

        if (prefs.isPaired) {
            if (!ShomerVpnService.isVpnActive) {
                isInitializingProtection = true
                initialCaCheckDone = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                initStartedAtMs = System.currentTimeMillis()
            }
            renderScreen()
            applyPairedStartup()
            if (isInitializingProtection) {
                mainHandler.postDelayed(initStatusPollRunnable, 120L)
            }
            if (intent?.getBooleanExtra(EXTRA_OPEN_UNLOCK_REQUEST, false) == true) {
                val targetPkg = intent.getStringExtra(EXTRA_UNLOCK_TARGET_PACKAGE)
                intent.removeExtra(EXTRA_OPEN_UNLOCK_REQUEST)
                intent.removeExtra(EXTRA_UNLOCK_TARGET_PACKAGE)
                mainHandler.postDelayed({ showUnlockRequestDialog(targetPkg) }, 250L)
            }
        } else {
            renderScreen()
        }
    }

    private fun applyPairedStartup() {
        ProgressiveSyncScheduler.schedule(this)
        DeviceOwnerHardening.applyHardening(
            context = this,
            lockFactoryReset = prefs.lockMode != "unlocked",
        )
        // Silently generate & auto-install Local CA on Device Owner phones (zero prompts, strictly off UI thread)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ioExecutor.execute {
                try {
                    val cert = localCaManager.ensureInitialized()
                    var installed = localCaManager.isInstalledInAndroidTrustStore()
                    if (!installed) {
                        installed = DeviceOwnerHardening.installLocalCaSilently(this, cert.encoded)
                    }
                    cachedCaInstalled = installed
                } catch (_: Exception) {
                } finally {
                    initialCaCheckDone = true
                    mainHandler.post {
                        if (isInitializingProtection && ShomerVpnService.isVpnActive) {
                            isInitializingProtection = false
                        }
                        renderScreen()
                    }
                }
            }
        } else {
            initialCaCheckDone = true
        }
        startSafeProtectionService()
    }

    private fun refreshCaInstalledAsync() {
        ioExecutor.execute {
            try {
                val installed = localCaManager.isInstalledInAndroidTrustStore()
                if (installed != cachedCaInstalled) {
                    cachedCaInstalled = installed
                    mainHandler.post { renderScreen() }
                }
            } catch (_: Exception) {
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.action == InAppUpdateInstaller.ACTION_INSTALL_SESSION_STATUS) {
            handleInstallSessionStatus(intent)
            return
        }
        if (intent.getBooleanExtra(EXTRA_OPEN_UNLOCK_REQUEST, false) && prefs.isPaired) {
            val targetPkg = intent.getStringExtra(EXTRA_UNLOCK_TARGET_PACKAGE)
            intent.removeExtra(EXTRA_OPEN_UNLOCK_REQUEST)
            intent.removeExtra(EXTRA_UNLOCK_TARGET_PACKAGE)
            mainHandler.post { showUnlockRequestDialog(targetPkg) }
            return
        }
        if (BuildConfig.DEBUG && !prefs.isPaired && prefs.reloadFromDiskForDebugProvisioning(this)) {
            applyPairedStartup()
            renderScreen()
        } else if (prefs.isPaired && !ShomerVpnService.isVpnActive) {
            startSafeProtectionService()
        }
    }

    /** Handles Android PackageInstaller.Session callbacks directly in foreground Activity (zero Android 14/HyperOS BAL drop). */
    private fun handleInstallSessionStatus(intent: Intent) {
        val status = intent.getIntExtra(
            android.content.pm.PackageInstaller.EXTRA_STATUS,
            android.content.pm.PackageInstaller.STATUS_FAILURE,
        )
        when (status) {
            android.content.pm.PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirmIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_INTENT)
                }
                if (confirmIntent != null) {
                    try {
                        startActivity(confirmIntent)
                    } catch (_: Exception) {
                        showBanner(t("לא ניתן לפתוח את מסך העדכון", "Could not open update dialog"), isError = true)
                    }
                }
            }
            android.content.pm.PackageInstaller.STATUS_SUCCESS -> {
                showBanner(t("העדכון הושלם בהצלחה!", "Update installed successfully!"), isError = false)
            }
            android.content.pm.PackageInstaller.STATUS_FAILURE_ABORTED -> {
                // User cancelled install prompt
            }
            else -> {
                val msg = intent.getStringExtra(android.content.pm.PackageInstaller.EXTRA_STATUS_MESSAGE)
                showBanner(
                    t("העדכון לא הושלם (${msg ?: status})", "Update failed (${msg ?: status})"),
                    isError = true,
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (BuildConfig.DEBUG && !prefs.isPaired && prefs.reloadFromDiskForDebugProvisioning(this)) {
            applyPairedStartup()
        }
        renderScreen()
        refreshCaInstalledAsync()
        mainHandler.removeCallbacks(periodicSyncRunnable)
        checkForAppUpdates()
        if (prefs.isPaired) {
            if (!ShomerVpnService.isVpnActive) {
                startSafeProtectionService()
            }
            syncPolicy(silent = true)
            mainHandler.postDelayed(periodicSyncRunnable, SYNC_INTERVAL_MS)
        } else if (BuildConfig.DEBUG) {
            mainHandler.removeCallbacks(debugProvisioningWatcher)
            mainHandler.postDelayed(debugProvisioningWatcher, 1_000L)
        }
    }

    override fun onPause() {
        super.onPause()
        mainHandler.removeCallbacks(periodicSyncRunnable)
        mainHandler.removeCallbacks(debugProvisioningWatcher)
    }

    override fun onDestroy() {
        updateModal?.dismiss()
        mainHandler.removeCallbacks(periodicSyncRunnable)
        mainHandler.removeCallbacks(initStatusPollRunnable)
        mainHandler.removeCallbacks(debugProvisioningWatcher)
        ioExecutor.shutdownNow()
        updateExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    REQ_POST_NOTIFICATIONS,
                )
            }
        }
    }

    private fun startSafeProtectionService() {
        try {
            val intent = Intent(this, ShomerVpnService::class.java).apply {
                action = if (ShomerVpnService.isVpnActive) {
                    ShomerVpnService.ACTION_RELOAD_POLICY
                } else {
                    ShomerVpnService.ACTION_START
                }
            }
            ContextCompat.startForegroundService(this, intent)
        } catch (_: Exception) {
            // Safe fallback if background start restrictions apply
        }
    }

    private fun runWithProminentDisclosure(
        permission: ProminentDisclosurePolicy.SensitivePermission,
        onProceed: () -> Unit,
    ) {
        val gate = ProminentDisclosurePolicy.ConsentGate(prefs.disclosureConsentStore())
        gate.request(
            permission = permission,
            onShowDisclosure = { spec, onAccept, onDecline ->
                val title = if (isHe) spec.titleHe else spec.titleEn
                val message = ProminentDisclosurePolicy.formatMessage(spec, isHebrew = isHe)
                val acceptLabel = if (isHe) {
                    ProminentDisclosurePolicy.ACCEPT_LABEL_HE
                } else {
                    ProminentDisclosurePolicy.ACCEPT_LABEL_EN
                }
                val declineLabel = if (isHe) {
                    ProminentDisclosurePolicy.DECLINE_LABEL_HE
                } else {
                    ProminentDisclosurePolicy.DECLINE_LABEL_EN
                }
                AlertDialog.Builder(this)
                    .setTitle(title)
                    .setMessage(message)
                    .setCancelable(true)
                    .setPositiveButton(acceptLabel) { dialog, _ ->
                        dialog.dismiss()
                        onAccept()
                    }
                    .setNegativeButton(declineLabel) { dialog, _ ->
                        dialog.dismiss()
                        onDecline()
                    }
                    .setOnCancelListener { onDecline() }
                    .show()
            },
            onProceed = onProceed,
        )
    }

    private fun requestAndStartLocalDnsVpn() {
        runWithProminentDisclosure(ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE) {
            launchSystemVpnPrepareOrStart()
        }
    }

    private fun launchSystemVpnPrepareOrStart() {
        val prepareIntent = VpnService.prepare(this)
        if (prepareIntent != null) {
            try {
                @Suppress("DEPRECATION")
                startActivityForResult(prepareIntent, REQ_VPN_PREPARE)
            } catch (e: Exception) {
                showBanner(
                    t("לא ניתן לפתוח בקשת VPN: ${e.message ?: "שגיאה"}", "Could not request VPN permission"),
                    isError = true,
                )
            }
        } else {
            val intent = Intent(this, ShomerVpnService::class.java).apply {
                action = ShomerVpnService.ACTION_START
            }
            ContextCompat.startForegroundService(this, intent)
            mainHandler.postDelayed({ renderScreen(t("הגנת שומר+ הופעלה בהצלחה!", "Shomer+ protection is now active!")) }, 450)
        }
    }

    @Suppress("DEPRECATION")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_VPN_PREPARE) {
            if (resultCode == Activity.RESULT_OK) {
                val intent = Intent(this, ShomerVpnService::class.java).apply {
                    action = ShomerVpnService.ACTION_START
                }
                ContextCompat.startForegroundService(this, intent)
                mainHandler.postDelayed(
                    { renderScreen(t("הגנת שומר+ פעילה! האתרים החסומים נאכפים כעת.", "Shomer+ VPN active! Blocked sites are now enforced.")) },
                    500,
                )
            } else {
                showBanner(
                    t("נדרש אישור VPN מקומי כדי לחסום אתרים כמו טיקטוק ואינסטגרם.", "Local VPN permission is required to enforce site blocking."),
                    isError = true,
                )
            }
        }
    }

    private fun stopSafeProtectionService() {
        try {
            val intent = Intent(this, ShomerVpnService::class.java).apply {
                action = ShomerVpnService.ACTION_STOP
            }
            startService(intent)
        } catch (_: Exception) {
            stopService(Intent(this, ShomerVpnService::class.java))
        }
    }

    private fun renderScreen(statusMessage: String? = null, isError: Boolean = false) {
        val p = palette()
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        rootScroll.layoutDirection = dir
        rootContainer.layoutDirection = dir
        rootScroll.setBackgroundColor(p.bg)
        window.statusBarColor = p.bg
        window.navigationBarColor = p.bg
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = !p.isDark
            isAppearanceLightNavigationBars = !p.isDark
        }
        rootContainer.removeAllViews()

        // Top Bar: Brand "שומר+" + Sleek Language Toggle Pill
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = dir
            setPadding(0, dp(4), 0, dp(18))
        }

        val brandText = t("שומר+", "Shomer+")
        val brandSpan = SpannableString(brandText).apply {
            val plusIdx = brandText.indexOf('+')
            if (plusIdx >= 0) {
                setSpan(
                    ForegroundColorSpan(p.brandLime),
                    plusIdx,
                    plusIdx + 1,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE,
                )
            }
        }
        val brandView = TextView(this).apply {
            text = brandSpan
            textSize = 24f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.textPrimary)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        topBar.addView(brandView)

        // Crisp, Mathematically Centered Vector Icon Buttons (Sync & Request Unlock) when paired
        syncBtnView = null
        unlockBtnView = null
        if (prefs.isPaired) {
            fun makeTopVectorIcon(drawableRes: Int, contentDesc: String, onClick: () -> Unit): ImageView {
                return ImageView(this).apply {
                    setImageResource(drawableRes)
                    setColorFilter(p.textMuted)
                    scaleType = ImageView.ScaleType.FIT_CENTER
                    val iconPad = dp(9)
                    setPadding(iconPad, iconPad, iconPad, iconPad)
                    contentDescription = contentDesc
                    background = roundedRect(fillColor = p.card, strokeColor = p.border, radiusDp = 19)
                    layoutParams = LinearLayout.LayoutParams(dp(38), dp(38)).apply {
                        marginEnd = dp(8)
                    }
                    setOnClickListener { onClick() }
                }
            }
            val topSyncIcon = makeTopVectorIcon(R.drawable.ic_sync_clean, t("סנכרן עכשיו", "Sync Now")) {
                syncPolicy(silent = false)
                checkForAppUpdates(forceShow = true)
            }
            val topPlusIcon = makeTopVectorIcon(R.drawable.ic_plus_clean, t("בקשת פתיחה", "Request Unlock")) {
                showUnlockRequestDialog()
            }
            syncBtnView = topSyncIcon
            unlockBtnView = topPlusIcon
            topBar.addView(topSyncIcon)
            topBar.addView(topPlusIcon)
        }

        val langPill = TextView(this).apply {
            text = if (isHe) "English" else "עברית"
            textSize = 12.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.textMuted)
            setPadding(dp(14), dp(7), dp(14), dp(7))
            background = roundedRect(fillColor = p.card, strokeColor = p.border, radiusDp = 20)
            setOnClickListener {
                prefs.isHebrew = !prefs.isHebrew
                renderScreen()
            }
        }
        topBar.addView(langPill)
        rootContainer.addView(topBar)

        // Zero thin green-bordered banners anywhere — errors use sleek centered ShomerStatusModal,
        // and in-flight auth progress renders cleanly inside the primary action button.
        if (isError && !statusMessage.isNullOrBlank()) {
            showBanner(statusMessage, isError = true)
        }

        if (prefs.isPaired) {
            if (isInitializingProtection) {
                renderInitializingScreen(p)
            } else {
                renderDashboard(p)
            }
        } else {
            renderPairingScreen(p)
        }
    }

    private fun renderInitializingScreen(p: Palette) {
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            layoutDirection = dir
            setPadding(dp(20), dp(96), dp(20), dp(96))
        }
        val spinner = android.widget.ProgressBar(this).apply {
            isIndeterminate = true
            layoutParams = LinearLayout.LayoutParams(dp(44), dp(44)).apply {
                bottomMargin = dp(20)
            }
        }
        val title = TextView(this).apply {
            text = t("בודק מצב הגנה...", "Checking protection status...")
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.textPrimary)
            gravity = Gravity.CENTER
        }
        val sub = TextView(this).apply {
            text = t("מאמת חיבור VPN והגדרות מכשיר", "Verifying local VPN and device policy")
            textSize = 13.5f
            setTextColor(p.textMuted)
            gravity = Gravity.CENTER
            setPadding(0, dp(8), 0, 0)
        }
        box.addView(spinner)
        box.addView(title)
        box.addView(sub)
        rootContainer.addView(box)
    }

    private fun showBanner(message: String, isError: Boolean = false) {
        if (!isError) return
        ShomerStatusModal.show(
            activity = this,
            isHe = isHe,
            title = t("שים לב", "Notice"),
            subtitle = message,
            isError = true,
        )
    }

    private fun setAuthButtonBusy(busy: Boolean, defaultLabel: String) {
        activeAuthBtn?.apply {
            isEnabled = !busy
            alpha = if (busy) 0.65f else 1f
            text = if (busy) t("מתחבר...", "Connecting...") else defaultLabel
        }
    }

    private fun renderPairingScreen(p: Palette) {
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val txtDir = if (isHe) View.TEXT_DIRECTION_RTL else View.TEXT_DIRECTION_LTR

        // Centered Calm Brand Emblem + Editorial Headline (ZERO outer card box — matches Web login!)
        val headerBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutDirection = dir
            setPadding(dp(4), dp(14), dp(4), dp(22))
        }
        val shieldCircle = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(p.brandSoft)
            setStroke(dp(1), p.brand)
        }
        headerBox.addView(
            TextView(this).apply {
                text = "+"
                textSize = 28f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.brand)
                gravity = Gravity.CENTER
                background = shieldCircle
                layoutParams = LinearLayout.LayoutParams(dp(56), dp(56)).apply {
                    bottomMargin = dp(14)
                }
            },
        )
        headerBox.addView(
            TextView(this).apply {
                text = t("התחברות לשומר+", "Sign in to Shomer+")
                textSize = 24f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textPrimary)
                gravity = Gravity.CENTER
            },
        )
        headerBox.addView(
            TextView(this).apply {
                text = t(
                    "חבר את הטלפון לחשבון שלך והגנת התוכן תסונכרן אוטומטית מהאתר.",
                    "Connect this device to your account — rules sync automatically from the web.",
                )
                textSize = 13.5f
                setTextColor(p.textMuted)
                gravity = Gravity.CENTER
                setPadding(dp(10), dp(6), dp(10), 0)
            },
        )
        rootContainer.addView(headerBox)

        // Minimalist Underlined Tab Bar (matches Web Dashboard rail — zero clunky pill boxes)
        val tabRail = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutDirection = dir
        }
        fun makeUnderlineTab(label: String, idx: Int): LinearLayout {
            val active = pairingTab == idx
            return LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                setOnClickListener {
                    if (pairingTab != idx) {
                        pairingTab = idx
                        renderScreen()
                    }
                }
                addView(
                    TextView(this@MainActivity).apply {
                        text = label
                        textSize = 14f
                        setTypeface(typeface, if (active) Typeface.BOLD else Typeface.NORMAL)
                        setTextColor(if (active) p.textPrimary else p.textDim)
                        gravity = Gravity.CENTER
                        setPadding(dp(8), dp(10), dp(8), dp(10))
                    },
                )
                addView(
                    View(this@MainActivity).apply {
                        setBackgroundColor(if (active) p.brand else p.border)
                        layoutParams = LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            dp(if (active) 2 else 1),
                        )
                    },
                )
            }
        }
        tabRail.addView(makeUnderlineTab(t("כניסה לחשבון", "Account Sign In"), 1))
        tabRail.addView(makeUnderlineTab(t("קוד חיבור", "Pairing Code"), 0))
        rootContainer.addView(tabRail, lpWithBottomMargin(22))

        fun fieldLabel(text: String): TextView = TextView(this).apply {
            this.text = text
            textSize = 12.5f
            textDirection = txtDir
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.textMuted)
            setPadding(dp(2), 0, dp(2), dp(6))
        }

        // Open Flat Form (zero card border!)
        val formBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = dir
        }

        if (pairingTab == 1) {
            formBox.addView(fieldLabel(t("כתובת אימייל", "Email address")))
            val emailInput = makeInput(
                p = p,
                hint = "name@example.com",
                initialText = "",
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS,
            )
            formBox.addView(emailInput, lpWithBottomMargin(16))

            formBox.addView(fieldLabel(t("סיסמה", "Password")))
            val passwordInput = makeInput(
                p = p,
                hint = "••••••••",
                initialText = "",
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD,
            )
            formBox.addView(passwordInput, lpWithBottomMargin(16))

            formBox.addView(fieldLabel(t("שם המכשיר (לזיהוי באתר)", "Device name")))
            val defaultDeviceName = "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}".trim()
            val deviceNameInput = makeInput(
                p = p,
                hint = t("לדוגמה: הטלפון של דניאל", "e.g. Daniel's Phone"),
                initialText = defaultDeviceName.ifBlank { "Android" },
                inputType = InputType.TYPE_CLASS_TEXT,
            )
            formBox.addView(deviceNameInput, lpWithBottomMargin(22))

            val signInBtn = makePrimaryButton(t("התחבר והפעל הגנה", "Sign In & Activate"), p) {
                val email = emailInput.text.toString().trim()
                val password = passwordInput.text.toString()
                val devName = deviceNameInput.text.toString().trim().ifBlank { "Android" }
                if (email.isEmpty() || password.isEmpty()) {
                    showBanner(t("נא להזין אימייל וסיסמה", "Email and password are required"), isError = true)
                    return@makePrimaryButton
                }
                performLoginAndPair(prefs.serverUrl, email, password, devName)
            }
            activeAuthBtn = signInBtn
            formBox.addView(signInBtn, lpWithBottomMargin(16))
        } else {
            formBox.addView(fieldLabel(t("קוד חיבור מהאתר", "Pairing code from dashboard")))
            val codeInput = makeInput(
                p = p,
                hint = "SHMR-XXXX",
                initialText = "",
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS,
            )
            formBox.addView(codeInput, lpWithBottomMargin(8))

            formBox.addView(
                TextView(this).apply {
                    text = t(
                        "באתר לחץ על «הוסף מכשיר» כדי לקבל קוד חד-פעמי בן 4 תווים.",
                        "In the web dashboard, click 'Add Device' to generate a 4-character pairing code.",
                    )
                    textSize = 12f
                    textDirection = txtDir
                    setTextColor(p.textDim)
                },
                lpWithBottomMargin(20),
            )

            val pairBtn = makePrimaryButton(t("חבר והפעל הגנה", "Pair & Activate"), p) {
                val code = codeInput.text.toString().trim()
                if (code.isEmpty()) {
                    showBanner(t("נא להזין קוד חיבור תקין", "Please enter a pairing code"), isError = true)
                    return@makePrimaryButton
                }
                performPairWithCode(prefs.serverUrl, code)
            }
            activeAuthBtn = pairBtn
            formBox.addView(pairBtn, lpWithBottomMargin(16))
        }

        // Clean Web Signup Link
        formBox.addView(
            TextView(this).apply {
                text = t("אין לך עדיין חשבון? פתח חשבון חינם באתר ←", "New here? Create a free account on the web →")
                textSize = 13f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.brand)
                gravity = Gravity.CENTER
                setPadding(dp(8), dp(12), dp(8), dp(12))
                setOnClickListener { openWebDashboard() }
            },
        )

        // Discreet Footer
        formBox.addView(
            TextView(this).apply {
                text = t(
                    "שומר+ · v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE}) · קוד פתוח ובחינם לתמיד",
                    "Shomer+ · v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE}) · Free & open source",
                )
                textSize = 11f
                setTextColor(p.textDim)
                gravity = Gravity.CENTER
                setPadding(0, dp(16), 0, dp(8))
            },
        )

        rootContainer.addView(formBox)
    }

    private fun renderDashboard(p: Palette) {
        // Gamban 3-Pillar checklist: VPN + Accessibility/Overlay + Device Admin + Battery + clean Private DNS.
        // The Chrome local CA is intentionally NOT required (it caused "Your connection is not private").
        val checklist = ProtectionChecklist.evaluate(
            hasChannelGuard = BuildConfig.HAS_CHANNEL_GUARD,
            vpnLive = ShomerVpnService.isVpnActive,
            accessibilityEnabled = BuildConfig.HAS_CHANNEL_GUARD && isChannelGuardServiceEnabled(),
            overlayGranted = BuildConfig.HAS_CHANNEL_GUARD && canDrawOverlaysSafe(),
            deviceAdminActive = isDeviceAdminActive(),
            batteryUnrestricted = isBatteryOptimizationIgnored(),
            privateDnsClean = !hasConflictingPrivateDns(),
        )
        val vpnLive = checklist.vpnLive
        val batteryOk = checklist.batteryOk
        val privateDnsClean = checklist.privateDnsClean
        val accessibilityOk = checklist.accessibilityOk
        val overlayOk = checklist.overlayOk
        val deviceAdminOk = checklist.deviceAdminOk
        val fullyProtected = vpnLive && accessibilityOk && overlayOk && deviceAdminOk && batteryOk && privateDnsClean
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val txtDir = if (isHe) View.TEXT_DIRECTION_RTL else View.TEXT_DIRECTION_LTR

        // 1. Open, Flat, Calm Shield Hero (ZERO card box around it!)
        val heroBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutDirection = dir
            setPadding(dp(8), dp(24), dp(8), dp(24))
        }

        val statusCircleBg = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(if (fullyProtected) p.brandSoft else p.dangerBg)
            setStroke(dp(2), if (fullyProtected) p.brand else p.dangerBorder)
        }
        heroBox.addView(
            TextView(this).apply {
                text = if (fullyProtected) "✓" else "!"
                textSize = 36f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(if (fullyProtected) p.brand else p.dangerText)
                gravity = Gravity.CENTER
                background = statusCircleBg
                layoutParams = LinearLayout.LayoutParams(dp(84), dp(84)).apply {
                    bottomMargin = dp(18)
                }
            },
        )

        heroBox.addView(
            TextView(this).apply {
                text = when {
                    fullyProtected -> t("המכשיר מוגן", "Device Protected")
                    !vpnLive -> t("ההגנה ממתינה להפעלה", "Protection Paused")
                    !accessibilityOk -> t("נדרש אישור חסימת אפליקציות ודפדפן", "App & Browser Blocking Required")
                    !overlayOk -> t("נדרש אישור מסך מגן מיידי", "Instant Shield Overlay Required")
                    !deviceAdminOk -> t("נדרשת הגנה נגד הסרה", "Uninstall Protection Required")
                    !batteryOk -> t("נדרש אישור עבודה ברקע", "Background Permission Required")
                    else -> t("נדרש כיבוי Private DNS", "Private DNS Conflict")
                }
                textSize = 26f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textPrimary)
                gravity = Gravity.CENTER
            },
        )

        heroBox.addView(
            TextView(this).apply {
                val devName = prefs.deviceName.ifBlank { t("מכשיר אנדרואיד", "Android Device") }
                text = if (fullyProtected) {
                    "${formatPolicyLevel(prefs.policyLevel)} · ${formatFilteringModeShort(prefs.filteringMode)} · $devName"
                } else {
                    t("השלם את הדרישות למטה כדי שההגנה תמשיך לפעול גם כשהאפליקציה סגורה.", "Complete the required steps below so protection stays active in the background.")
                }
                textSize = 14f
                setTextColor(p.textMuted)
                gravity = Gravity.CENTER
                setPadding(dp(12), dp(6), dp(12), dp(16))
            },
        )

        // Subtle Filtering Mode Pill (Local vs Zero-Log Cloud DoH — 1-tap toggle when unlocked)
        modePillView = null
        if (fullyProtected) {
            val isCloud = prefs.filteringMode == "cloud_zero_log_doh"
            val pill = TextView(this).apply {
                text = if (isCloud) {
                    t("מצב סינון: ענן ללא לוגים (DoH)  ⇄", "Mode: Zero-Log Cloud DoH  ⇄")
                } else {
                    t("מצב סינון: מקומי במכשיר  ⇄", "Mode: Local On-Device  ⇄")
                }
                textSize = 12.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(if (isCloud) p.brand else p.textMuted)
                setPadding(dp(16), dp(8), dp(16), dp(8))
                background = roundedRect(
                    fillColor = if (isCloud) p.brandSoft else p.cardSubtle,
                    strokeColor = if (isCloud) p.brand else p.border,
                    radiusDp = 20,
                )
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply {
                    bottomMargin = dp(20)
                }
                setOnClickListener { showFilteringModeDialog() }
            }
            modePillView = pill
            heroBox.addView(pill)
        }

        // Primary CTA — Gamban 3-Pillar guided setup, ONE step at a time:
        // VPN -> Accessibility -> Overlay -> Device Admin -> Battery -> Private DNS -> Manage on Web
        when (checklist.nextStep) {
            ProtectionChecklist.Step.VPN -> {
                heroBox.addView(
                    makePrimaryButton(t("הפעל הגנת רשת (VPN מקומי)", "Enable Network Protection (Local VPN)"), p) {
                        requestAndStartLocalDnsVpn()
                    },
                )
            }
            ProtectionChecklist.Step.ACCESSIBILITY -> {
                heroBox.addView(
                    makePrimaryButton(t("הפעל חסימת אפליקציות ודפדפן (חובה)", "Enable App & Browser Blocking (Required)"), p) {
                        openAccessibilitySettings()
                    },
                )
                if (isXiaomiOrPocoDevice()) {
                    heroBox.addView(
                        TextView(this).apply {
                            text = t(
                                "חסום כהגדרה מוגבלת ב-POCO/Xiaomi? לחץ לפתיחת פרטי האפליקציה (⋮ ← אפשר הגדרות מוגבלות)",
                                "Blocked as restricted setting on POCO/Xiaomi? Tap for App Info (⋮ → Allow restricted settings)",
                            )
                            textSize = 12.5f
                            setTypeface(typeface, Typeface.BOLD)
                            setTextColor(p.brand)
                            gravity = Gravity.CENTER
                            setPadding(dp(12), dp(14), dp(12), dp(6))
                            setOnClickListener { openAppInfoSettings() }
                        },
                    )
                }
            }
            ProtectionChecklist.Step.OVERLAY -> {
                heroBox.addView(
                    makePrimaryButton(t("אשר מסך מגן מיידי (0ms)", "Allow Instant Shield Overlay (0ms)"), p) {
                        openOverlayPermissionSettings()
                    },
                )
            }
            ProtectionChecklist.Step.DEVICE_ADMIN -> {
                heroBox.addView(
                    makePrimaryButton(t("הפעל הגנה נגד הסרה (Device Admin)", "Enable Uninstall Protection (Device Admin)"), p) {
                        requestDeviceAdminActivation()
                    },
                )
                heroBox.addView(
                    TextView(this).apply {
                        text = t(
                            "מונע הסרה לא מורשית של שומר+ — בדיוק כמו Gamban. ללא הרשאת מחיקת נתונים.",
                            "Prevents unauthorized removal of Shomer+ — just like Gamban. No data-wipe permission.",
                        )
                        textSize = 12.5f
                        setTextColor(p.textMuted)
                        gravity = Gravity.CENTER
                        setPadding(dp(12), dp(12), dp(12), dp(4))
                    },
                )
            }
            ProtectionChecklist.Step.BATTERY -> {
                heroBox.addView(
                    makePrimaryButton(t("אשר עבודה רציפה ברקע", "Allow Background Survival"), p) {
                        requestIgnoreBatteryOptimizations()
                    },
                )
                if (isXiaomiOrPocoDevice()) {
                    heroBox.addView(
                        TextView(this).apply {
                            text = t(
                                "מכשירי POCO / Xiaomi: פתח «הפעלה אוטומטית» (Autostart) כדי ש-HyperOS לא יסגור את שומר+",
                                "POCO / Xiaomi: Open Autostart so HyperOS never kills Shomer+ in background",
                            )
                            textSize = 12.5f
                            setTypeface(typeface, Typeface.BOLD)
                            setTextColor(p.brand)
                            gravity = Gravity.CENTER
                            setPadding(dp(12), dp(14), dp(12), dp(4))
                            setOnClickListener { openXiaomiAutostartSettings() }
                        },
                    )
                }
                if (openedBatterySettings || isXiaomiOrPocoDevice()) {
                    heroBox.addView(
                        TextView(this).apply {
                            text = t("בחרתי «אין הגבלות» — המשך ✓", "I selected 'No restrictions' — Continue ✓")
                            textSize = 13.5f
                            setTypeface(typeface, Typeface.BOLD)
                            setTextColor(p.brand)
                            gravity = Gravity.CENTER
                            setPadding(dp(12), dp(14), dp(12), dp(6))
                            setOnClickListener {
                                prefs.batteryConfirmedByUser = true
                                openedBatterySettings = false
                                renderScreen(t("עבודה רציפה ברקע אושרה ✓", "Background protection confirmed ✓"))
                            }
                        },
                    )
                }
            }
            ProtectionChecklist.Step.PRIVATE_DNS -> {
                heroBox.addView(
                    makePrimaryButton(t("כבה Private DNS חיצוני", "Turn Off External Private DNS"), p) {
                        openPrivateDnsSettings()
                    },
                )
            }
            null -> {
                heroBox.addView(
                    makePrimaryButton(t("ניהול הגדרות באתר", "Manage Settings on Web"), p) {
                        openWebDashboard()
                    },
                )
                // Advanced opt-in ONLY (filteringMode == local_https_proxy): never part of required onboarding.
                if (prefs.filteringMode == VpnHttpProxyPolicy.MODE_LOCAL_HTTPS_PROXY && !cachedCaInstalled) {
                    heroBox.addView(
                        TextView(this).apply {
                            text = t("מצב HTTPS מתקדם: התקן רישיון הגנה (אופציונלי)", "Advanced HTTPS mode: install protection license (optional)")
                            textSize = 12.5f
                            setTextColor(p.textMuted)
                            gravity = Gravity.CENTER
                            setPadding(dp(12), dp(12), dp(12), dp(4))
                            setOnClickListener { launchLocalCaInstall(localCaManager) }
                        },
                    )
                }
            }
        }
        // 0. Post-Update Missing Permission Action Card (Enterprise only, passive — NEVER auto-pops a dialog)
        buildAppLockPermissionCard(p)?.let { rootContainer.addView(it, lpWithBottomMargin(14)) }

        rootContainer.addView(heroBox, lpWithBottomMargin(8))

        // 2. Guided Auto-Advancing Gamban 3-Pillar Setup Wizard (ONLY shown when any step is missing).
        //    The Chrome CA certificate step was removed: it caused "Your connection is not private".
        if (!fullyProtected) {
            rootContainer.addView(
                OnboardingPermissionsCard.build(
                    context = this,
                    p = ShomerTheme.palette(this),
                    isHe = isHe,
                    state = OnboardingPermissionsCard.State(
                        vpnActive = vpnLive,
                        batteryUnrestricted = batteryOk,
                        privateDnsClean = privateDnsClean,
                        appGuardActive = accessibilityOk,
                        overlayGranted = overlayOk,
                        deviceAdminActive = deviceAdminOk,
                        hasChannelGuard = BuildConfig.HAS_CHANNEL_GUARD,
                    ),
                    showAllSteps = showAllSetupSteps,
                    onToggleShowAll = {
                        showAllSetupSteps = !showAllSetupSteps
                        renderScreen()
                    },
                    onActivateVpn = { requestAndStartLocalDnsVpn() },
                    onRequestBattery = { requestIgnoreBatteryOptimizations() },
                    onOpenPrivateDns = { openPrivateDnsSettings() },
                    onEnableAppGuard = { openAccessibilitySettings() },
                    onGrantOverlay = { openOverlayPermissionSettings() },
                    onActivateDeviceAdmin = { requestDeviceAdminActivation() },
                ),
                lpWithBottomMargin(18),
            )
        }

        // 5. Quiet, Airy Bottom Links (ZERO divider lines, ZERO clutter)
        val linksRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutDirection = dir
            setPadding(0, dp(8), 0, dp(8))
        }
        linksRow.addView(
            TextView(this).apply {
                text = t("VPN תמיד-פעיל", "Always-On VPN")
                textSize = 12.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textMuted)
                setPadding(dp(12), dp(8), dp(12), dp(8))
                setOnClickListener { openVpnSettings() }
            },
        )
        linksRow.addView(
            TextView(this).apply {
                text = "·"
                textSize = 13f
                setTextColor(p.textDim)
            },
        )
        linksRow.addView(
            TextView(this).apply {
                text = t("ניתוק ואיפוס", "Reset")
                textSize = 12.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.dangerText)
                setPadding(dp(12), dp(8), dp(12), dp(8))
                setOnClickListener { confirmDisconnectAndReset() }
            },
        )
        rootContainer.addView(linksRow)

        // 6. Tiny Discreet Footer
        rootContainer.addView(
            TextView(this).apply {
                text = t(
                    "שומר+ · v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE}) · סנכרון אוטומטי פעיל",
                    "Shomer+ · v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE}) · Auto-sync active",
                )
                textSize = 11f
                setTextColor(p.textDim)
                gravity = Gravity.CENTER
                setPadding(0, dp(10), 0, dp(8))
            },
        )
    }

    private fun formatFilteringModeShort(mode: String): String = when (mode.lowercase()) {
        "cloud_zero_log_doh" -> t("ענן ללא לוגים", "Zero-Log Cloud")
        "cloud_deep_proxy" -> t("פרוקסי עמוק", "Deep Proxy")
        else -> t("סינון מקומי", "Local Filter")
    }

    private fun showFilteringModeDialog() {
        if (prefs.lockMode != "unlocked") {
            ShomerStatusModal.show(
                activity = this,
                isHe = isHe,
                title = t("המכשיר נעול לשינויים", "Device Locked"),
                subtitle = t(
                    "כדי להחליף בין סינון מקומי לענן ללא לוגים, בצע את השינוי מדשבורד האינטרנט עם קוד האפוטרופוס.",
                    "To switch filtering modes while locked, update the setting from the web dashboard.",
                ),
                isError = true,
            )
            return
        }

        val currentIsCloud = prefs.filteringMode == "cloud_zero_log_doh"
        val targetMode = if (currentIsCloud) "local_on_device" else "cloud_zero_log_doh"
        val title = t("החלפת מצב סינון", "Switch Filtering Mode")
        val msg = if (targetMode == "cloud_zero_log_doh") {
            t(
                "עבור למצב «ענן ללא לוגים (Zero-Log DoH)»?\n\nהשאילתות יסוננו בזיכרון RAM בלבד מול מאגרי HaGeZi (ללא שמירת היסטוריה או לוגים בשום מקום), עם גיבוי אוטומטי למקומי אם השרת לא זמין.",
                "Switch to Zero-Log Cloud DoH?\n\nQueries are filtered in RAM-only against HaGeZi feeds (zero history or logs stored anywhere), with automatic local failover.",
            )
        } else {
            t(
                "עבור למצב «סינון מקומי במכשיר»?\n\nכל הסינון מתבצע ישירות בטלפון שלך ללא מעבר בשרתי שומר+, לפרטיות מקסימלית ומהירות מיידית.",
                "Switch to Local On-Device filtering?\n\nAll filtering runs directly on your phone without routing through Shomer+ servers.",
            )
        }

        ShomerStatusModal.showConfirm(
            activity = this,
            isHe = isHe,
            symbol = "⇄",
            title = title,
            subtitle = msg,
            confirmLabel = if (targetMode == "cloud_zero_log_doh") t("הפעל ענן ללא לוגים", "Enable Cloud DoH") else t("עבור לסינון מקומי", "Use Local Filter"),
            onConfirm = { applyFilteringModePatch(targetMode) },
        )
    }

    private fun applyFilteringModePatch(targetMode: String) {
        if (!prefs.isPaired || isBusy) return
        isBusy = true
        modePillView?.apply {
            text = t("מעדכן מצב...", "Updating mode...")
            alpha = 0.6f
        }
        val server = prefs.serverUrl
        val token = prefs.deviceToken
        ioExecutor.execute {
            try {
                val patch = JSONObject().put("filteringMode", targetMode)
                val synced = ShomerApiClient.patchPolicy(server, token, patch)
                prefs.savePolicySync(synced)
                mainHandler.post {
                    isBusy = false
                    startSafeProtectionService()
                    renderScreen()
                    ShomerStatusModal.show(
                        activity = this,
                        isHe = isHe,
                        title = t("מצב הסינון עודכן", "Filtering Mode Updated"),
                        subtitle = if (targetMode == "cloud_zero_log_doh") {
                            t("ענן ללא לוגים (Zero-Log DoH) פעיל כעת במכשיר ומסונכרן לאתר.", "Zero-Log Cloud DoH is now active and synced with the web dashboard.")
                        } else {
                            t("סינון מקומי במכשיר פעיל כעת ומסונכרן לאתר.", "Local On-Device filtering is now active and synced with the web dashboard.")
                        },
                    )
                }
            } catch (e: ShomerApiException) {
                mainHandler.post {
                    isBusy = false
                    ShomerStatusModal.show(
                        activity = this,
                        isHe = isHe,
                        title = t("לא ניתן לשנות מצב", "Mode Update Blocked"),
                        subtitle = if (e.errorCode == "DEVICE_LOCKED") {
                            t("המכשיר נעול — יש לשנות מצב מהאתר.", "Device is locked — change mode from the web dashboard.")
                        } else {
                            t("השרת לא היה זמין כרגע. נסה שוב בעוד רגע.", "Could not reach server. Please retry shortly.")
                        },
                        isError = true,
                    )
                }
            } catch (_: Exception) {
                mainHandler.post {
                    isBusy = false
                    ShomerStatusModal.show(
                        activity = this,
                        isHe = isHe,
                        title = t("העדכון נכשל", "Update Failed"),
                        subtitle = t("בדוק את חיבור האינטרנט ונסה שוב.", "Check your connection and try again."),
                        isError = true,
                    )
                }
            }
        }
    }

    private fun openVpnSettings() {
        Toast.makeText(
            this,
            t("לחץ על גלגל השיניים ליד Shomer+ והפעל «VPN מופעל תמיד».", "Tap the gear icon next to Shomer+ and enable 'Always-on VPN'."),
            Toast.LENGTH_LONG,
        ).show()
        try {
            startActivity(Intent(Settings.ACTION_VPN_SETTINGS))
        } catch (_: Exception) {
            startActivity(Intent(Settings.ACTION_SETTINGS))
        }
    }

    private fun checkForAppUpdates(forceShow: Boolean = false) {
        val server = prefs.serverUrl
        updateExecutor.execute {
            try {
                val manifest = ShomerApiClient.fetchAndroidUpdateManifest(server) ?: return@execute
                val decision = AppUpdateEvaluator.evaluate(
                    currentVersionCode = BuildConfig.VERSION_CODE,
                    isEnterpriseFlavor = BuildConfig.HAS_CHANNEL_GUARD,
                    manifest = manifest,
                )
                InAppUpdateInstaller.notifyUpdateAvailableIfNew(this, prefs, decision, isHe)
                mainHandler.post {
                    pendingUpdate = decision
                    if (decision.status == AppUpdateEvaluator.Status.UP_TO_DATE) {
                        updateModal?.dismiss()
                        updateModal = null
                    } else {
                        val isMandatory = decision.status == AppUpdateEvaluator.Status.MANDATORY_UPDATE
                        val shouldShow = forceShow || isMandatory || dismissedOptionalUpdateCode != decision.latestVersionCode
                        if (shouldShow && updateModal?.isShowing != true && !isFinishing) {
                            updateModal = InAppUpdateModal(
                                activity = this,
                                isHe = isHe,
                                decision = decision,
                                onUpdateNow = { startInAppUpdate(decision) },
                                onDismissLater = { dismissedOptionalUpdateCode = decision.latestVersionCode },
                            ).also { it.show() }
                        }
                    }
                }
            } catch (_: Exception) {
                // Silent background update check — never disrupt user flow
            }
        }
    }

    private fun startInAppUpdate(decision: AppUpdateEvaluator.Decision) {
        if (isDownloadingUpdate) return
        if (!DeviceOwnerHardening.isDeviceOwner(this) && !InAppUpdateInstaller.canInstallPackages(this)) {
            Toast.makeText(
                this,
                t(
                    "כדי לעדכן ישירות מתוך האפליקציה, אשר «התקנת אפליקציות ממקור זה» וחזור לכאן.",
                    "Allow 'Install unknown apps' for Shomer+ to enable 1-tap in-app updates.",
                ),
                Toast.LENGTH_LONG,
            ).show()
            InAppUpdateInstaller.openInstallUnknownAppsSettings(this)
            return
        }
        isDownloadingUpdate = true
        updateModal?.setDownloadingState(true, t("מוריד עדכון (0%)...", "Downloading update (0%)..."))

        updateExecutor.execute {
            try {
                val apkFile = InAppUpdateInstaller.downloadApk(this, decision.apkUrl) { pct ->
                    mainHandler.post {
                        updateModal?.setDownloadingState(true, t("מוריד עדכון ($pct%)...", "Downloading update ($pct%)..."))
                    }
                }
                mainHandler.post {
                    updateModal?.setDownloadingState(true, t("פותח התקנה...", "Launching installer..."))
                }
                // Stage & commit PackageInstaller.Session directly to foreground MainActivity
                // (never kill VPN prematurely; zero Android 14/HyperOS BAL drop!)
                InAppUpdateInstaller.launchApkInstaller(this, apkFile)
                mainHandler.post {
                    isDownloadingUpdate = false
                    updateModal?.setDownloadingState(false)
                    updateModal?.dismiss()
                    updateModal = null
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isDownloadingUpdate = false
                    updateModal?.setDownloadingState(false)
                    showBanner(
                        t("שגיאה בהורדת העדכון — נסה שוב", "Update download failed — please retry"),
                        isError = true,
                    )
                }
            }
        }
    }

    private fun openWebDashboard() {
        try {
            val url = "${ShomerApiClient.normalizeBaseUrl(prefs.serverUrl)}/dashboard"
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (_: Exception) {
            showBanner(t("לא ניתן לפתוח את הדפדפן", "Could not open browser"), isError = true)
        }
    }

    private fun performPairWithCode(serverUrl: String, code: String) {
        if (isBusy) return
        isBusy = true
        val defaultLabel = t("חבר והפעל הגנה", "Pair & Activate")
        setAuthButtonBusy(true, defaultLabel)
        ioExecutor.execute {
            try {
                val result = ShomerApiClient.pairWithCode(serverUrl, code)
                prefs.savePairing(serverUrl, result)
                mainHandler.post {
                    isBusy = false
                    DeviceOwnerHardening.applyHardening(
                        context = this,
                        lockFactoryReset = prefs.lockMode != "unlocked",
                    )
                    ProgressiveSyncScheduler.schedule(this)
                    startSafeProtectionService()
                    renderScreen()
                    syncPolicy(silent = true)
                    requestAndStartLocalDnsVpn()
                    mainHandler.removeCallbacks(periodicSyncRunnable)
                    mainHandler.postDelayed(periodicSyncRunnable, SYNC_INTERVAL_MS)
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    setAuthButtonBusy(false, defaultLabel)
                    showBanner(t("שגיאת חיבור: ${e.message ?: "נכשל"}", "Pairing failed: ${e.message ?: "Error"}"), isError = true)
                }
            }
        }
    }

    private fun performLoginAndPair(
        serverUrl: String,
        email: String,
        password: String,
        deviceName: String,
    ) {
        if (isBusy) return
        isBusy = true
        val defaultLabel = t("התחבר והפעל הגנה", "Sign In & Activate")
        setAuthButtonBusy(true, defaultLabel)
        ioExecutor.execute {
            try {
                val result = ShomerApiClient.loginAndPair(serverUrl, email, password, deviceName)
                prefs.savePairing(serverUrl, result)
                mainHandler.post {
                    isBusy = false
                    DeviceOwnerHardening.applyHardening(
                        context = this,
                        lockFactoryReset = prefs.lockMode != "unlocked",
                    )
                    ProgressiveSyncScheduler.schedule(this)
                    startSafeProtectionService()
                    renderScreen()
                    syncPolicy(silent = true)
                    requestAndStartLocalDnsVpn()
                    mainHandler.removeCallbacks(periodicSyncRunnable)
                    mainHandler.postDelayed(periodicSyncRunnable, SYNC_INTERVAL_MS)
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    setAuthButtonBusy(false, defaultLabel)
                    showBanner(t("שגיאת התחברות: ${e.message ?: "נכשל"}", "Sign in failed: ${e.message ?: "Error"}"), isError = true)
                }
            }
        }
    }

    private fun syncPolicy(silent: Boolean) {
        if (!prefs.isPaired) return
        if (isBusy) {
            if (!silent) pendingManualSync = true
            return
        }
        isBusy = true
        if (!silent) {
            pendingManualSync = false
            syncBtnView?.apply {
                alpha = 0.4f
                animate().rotationBy(360f).setDuration(700L).start()
            }
        }
        val server = prefs.serverUrl
        val token = prefs.deviceToken
        ioExecutor.execute {
            try {
                val synced = ShomerApiClient.fetchPolicy(server, token)
                prefs.savePolicySync(synced)
                DeviceOwnerHardening.applyHardening(
                    context = this,
                    lockFactoryReset = prefs.lockMode != "unlocked",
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
                mainHandler.post {
                    isBusy = false
                    startSafeProtectionService()
                    renderScreen()
                    if (!silent) {
                        ShomerStatusModal.show(
                            activity = this,
                            isHe = isHe,
                            title = t("המדיניות סונכרנה בהצלחה", "Policy Synced"),
                            subtitle = t(
                                "כל ההגדרות העדכניות מהאתר פעילות כעת במכשיר.",
                                "All latest rules from your web dashboard are now active on this device.",
                            ),
                        )
                    } else if (pendingManualSync) {
                        pendingManualSync = false
                        syncPolicy(silent = false)
                    }
                }
            } catch (e: ShomerApiException) {
                mainHandler.post {
                    isBusy = false
                    renderScreen()
                    if (!silent) {
                        ShomerStatusModal.show(
                            activity = this,
                            isHe = isHe,
                            title = t("הסנכרון נכשל", "Sync Failed"),
                            subtitle = t("לא הצלחנו להתחבר כרגע לשרת. נסה שוב בעוד רגע.", "Could not reach server right now. Please try again."),
                            isError = true,
                        )
                    } else if (pendingManualSync) {
                        pendingManualSync = false
                        syncPolicy(silent = false)
                    }
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    renderScreen()
                    if (!silent) {
                        ShomerStatusModal.show(
                            activity = this,
                            isHe = isHe,
                            title = t("אין חיבור לרשת", "Network Error"),
                            subtitle = t("בדוק את החיבור לאינטרנט ונסה שוב.", "Please check your internet connection and retry."),
                            isError = true,
                        )
                    } else if (pendingManualSync) {
                        pendingManualSync = false
                        syncPolicy(silent = false)
                    }
                }
            }
        }
    }

    private fun patchPolicyFromDevice(patch: JSONObject) {
        if (!prefs.isPaired || isBusy) return
        isBusy = true
        showBanner(t("שומר ומסנכרן שינוי...", "Saving & syncing change..."))
        val server = prefs.serverUrl
        val token = prefs.deviceToken
        ioExecutor.execute {
            try {
                val synced = ShomerApiClient.patchPolicy(server, token, patch)
                prefs.savePolicySync(synced)
                mainHandler.post {
                    isBusy = false
                    DeviceOwnerHardening.applyHardening(
                        context = this,
                        lockFactoryReset = prefs.lockMode != "unlocked",
                    )
                    DeviceOwnerHardening.applyAppPolicy(
                        context = this,
                        level = synced.policy.level,
                        hideAppStore = synced.policy.hideAppStore,
                        blockedAppPackages = synced.blockedAppPackages.toSet(),
                        allowedAppPackages = synced.allowedAppPackages.toSet(),
                    )
                    startSafeProtectionService()
                    renderScreen(
                        statusMessage = t("השינוי נשמר וסונכרן (v${synced.policyVersion})", "Saved & synced (v${synced.policyVersion})"),
                        isError = false,
                    )
                }
            } catch (e: ShomerApiException) {
                mainHandler.post {
                    isBusy = false
                    val msg = if (e.errorCode == "DEVICE_LOCKED") {
                        t("המכשיר נעול — ניתן לשנות הגדרות רק מלוח הבקרה באתר.", "Device is locked — change settings from the Web Dashboard.")
                    } else {
                        t("לא ניתן לשמור (${e.statusCode}): ${e.message}", "Could not save (${e.statusCode}): ${e.message}")
                    }
                    renderScreen(statusMessage = msg, isError = true)
                }
            } catch (_: Exception) {
                mainHandler.post {
                    isBusy = false
                    renderScreen(
                        statusMessage = t("שגיאת רשת — נסה שוב", "Network error — please retry"),
                        isError = true,
                    )
                }
            }
        }
    }

    private fun launchLocalCaInstall(caMgr: LocalCaManager) {
        ioExecutor.execute {
            try {
                val cert = caMgr.ensureInitialized()
                val certBytes = cert.encoded
                // Export to public Downloads on Android 10+ so Android 11-15 OEM Settings pick it in 1 tap
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    try {
                        // Clean up previous exports so we NEVER accumulate (1), (2), (5) duplicates
                        contentResolver.delete(
                            android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                            "${android.provider.MediaStore.Downloads.DISPLAY_NAME} LIKE ?",
                            arrayOf("ShomerProtectionLicense%.crt"),
                        )
                        val values = android.content.ContentValues().apply {
                            put(android.provider.MediaStore.Downloads.DISPLAY_NAME, "ShomerProtectionLicense.crt")
                            put(android.provider.MediaStore.Downloads.MIME_TYPE, "application/x-x509-ca-cert")
                            put(android.provider.MediaStore.Downloads.IS_PENDING, 1)
                        }
                        val uri = contentResolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        if (uri != null) {
                            contentResolver.openOutputStream(uri)?.use { it.write(certBytes) }
                            values.clear()
                            values.put(android.provider.MediaStore.Downloads.IS_PENDING, 0)
                            contentResolver.update(uri, values, null, null)
                        }
                    } catch (_: Exception) {
                    }
                }
                mainHandler.post {
                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
                        try {
                            val installIntent = android.security.KeyChain.createInstallIntent().apply {
                                putExtra(android.security.KeyChain.EXTRA_CERTIFICATE, certBytes)
                                putExtra(android.security.KeyChain.EXTRA_NAME, "Shomer+ Protection License")
                            }
                            startActivity(installIntent)
                            return@post
                        } catch (_: Exception) {
                        }
                    }
                    ShomerStatusModal.showConfirm(
                        activity = this,
                        isHe = isHe,
                        symbol = "✓",
                        title = t("התקנת רישיון ההגנה (פעם אחת)", "Install Protection License (Once)"),
                        subtitle = t(
                            "הקובץ ShomerProtectionLicense.crt נשמר בתיקיית ההורדות.\n\nבהגדרות שייפתחו כעת בחר:\nהתקנת אישור ← אישור CA ← התקן בכל זאת ← ובחר את ShomerProtectionLicense.crt.",
                            "Saved ShomerProtectionLicense.crt to Downloads.\n\nIn Settings choose:\nInstall a certificate -> CA certificate -> Install anyway -> select ShomerProtectionLicense.crt.",
                        ),
                        confirmLabel = t("פתח הגדרות אבטחה", "Open Security Settings"),
                        cancelLabel = t("מאוחר יותר", "Later"),
                        onConfirm = {
                            try {
                                startActivity(Intent("android.settings.SECURITY_SETTINGS"))
                            } catch (_: Exception) {
                                try {
                                    startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS))
                                } catch (_: Exception) {
                                    startActivity(Intent(Settings.ACTION_SETTINGS))
                                }
                            }
                        },
                    )
                }
            } catch (_: Exception) {
                mainHandler.post {
                    ShomerStatusModal.show(
                        activity = this,
                        isHe = isHe,
                        title = t("שגיאה ביצירת רישיון ההגנה", "License Error"),
                        subtitle = t("נסה שוב בעוד רגע.", "Please try again."),
                        isError = true,
                    )
                }
            }
        }
    }

    private fun openPrivateDnsSettings() {
        Toast.makeText(
            this,
            t("העבר את Private DNS למצב «כבוי» (Off) כדי שסינון שומר+ יפעל ללא עקיפה.", "Set Private DNS to Off so Shomer+ local VPN rules are enforced."),
            Toast.LENGTH_LONG,
        ).show()
        try {
            startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS))
        } catch (_: Exception) {
            startActivity(Intent(Settings.ACTION_SETTINGS))
        }
    }

    private fun openAccessibilitySettings() {
        runWithProminentDisclosure(ProminentDisclosurePolicy.SensitivePermission.ACCESSIBILITY_SERVICE) {
            launchAccessibilitySettingsIntent()
        }
    }

    private fun launchAccessibilitySettingsIntent() {
        Toast.makeText(
            this,
            t("הפעל את שומר+ ברשימת שירותי הנגישות", "Enable Shomer+ under Accessibility Services"),
            Toast.LENGTH_LONG,
        ).show()
        try {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        } catch (_: Exception) {
            startActivity(Intent(Settings.ACTION_SETTINGS))
        }
    }

    private fun showUnlockRequestDialog(targetPackage: String? = null) {
        val prefill = if (!targetPackage.isNullOrBlank()) {
            val friendly = org.shomer.android.AppGuardMatcher.friendlyAppName(targetPackage, isHe)
            t("בקשה לפתיחת $friendly", "Request to unblock $friendly")
        } else {
            ""
        }
        ShomerStatusModal.showInput(
            activity = this,
            isHe = isHe,
            symbol = "?",
            title = t("בקשת פתיחה / אישור", "Request Unlock"),
            subtitle = t(
                "הבקשה תישלח ישירות ללוח הבקרה של מנהל החשבון לאישור מהיר.",
                "Your request will appear immediately in your guardian's web dashboard.",
            ),
            hint = t("לדוגמה: צריך לפתוח אתר לעבודה", "e.g. Need work website unblocked"),
            confirmLabel = t("שלח בקשה", "Submit Request"),
            initialText = prefill,
            onSubmit = { raw ->
                val reason = raw.ifBlank { t("בקשת פתיחה", "Policy change request") }
                submitUnlockRequest(reason)
            },
        )
    }

    private fun submitUnlockRequest(reason: String) {
        if (!prefs.isPaired || isBusy) return
        isBusy = true
        unlockBtnView?.apply {
            alpha = 0.4f
        }
        val server = prefs.serverUrl
        val token = prefs.deviceToken
        ioExecutor.execute {
            try {
                val created = ShomerApiClient.submitUnlockRequest(server, token, reason)
                prefs.latestRequestStatus = created.status
                prefs.latestRequestReason = created.reason
                mainHandler.post {
                    isBusy = false
                    renderScreen()
                    ShomerStatusModal.show(
                        activity = this,
                        isHe = isHe,
                        title = t("הבקשה נשלחה בהצלחה", "Request Sent"),
                        subtitle = t(
                            "הבקשה ממתינה כעת לאישור בלוח הבקרה של מנהל החשבון.",
                            "Your request is now waiting for approval in the web dashboard.",
                        ),
                    )
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    renderScreen()
                    ShomerStatusModal.show(
                        activity = this,
                        isHe = isHe,
                        title = t("שליחת הבקשה נכשלה", "Request Failed"),
                        subtitle = t("בדוק את החיבור לאינטרנט ונסה שוב.", "Check your connection and try again."),
                        isError = true,
                    )
                }
            }
        }
    }

    private fun confirmDisconnectAndReset() {
        // Strict Guardian Lock invariant: never let a generic approved unlock request bypass full device reset
        if (prefs.lockMode != "unlocked") {
            ShomerStatusModal.showConfirm(
                activity = this,
                isHe = isHe,
                symbol = "!",
                title = t("המכשיר נעול", "Device Locked"),
                subtitle = t(
                    "מכשיר זה מוגן בנעילת שותף. כדי לנתק או להסיר הגנה, שלח בקשת פתיחה למנהל החשבון או שחרר את הנעילה מהאתר.",
                    "This device is protected by Guardian Lock. Submit an unlock request or disable lock from the web dashboard first.",
                ),
                confirmLabel = t("שלח בקשת פתיחה", "Request Unlock"),
                cancelLabel = t("סגור", "Close"),
                isDanger = true,
                onConfirm = { showUnlockRequestDialog() },
            )
            return
        }

        ShomerStatusModal.showConfirm(
            activity = this,
            isHe = isHe,
            symbol = "!",
            title = t("ניתוק ואיפוס חירום", "Emergency Reset"),
            subtitle = t(
                "פעולה זו תנתק את המכשיר מהחשבון ותפסיק את ההגנה המקומית.",
                "This disconnects the device and stops local protection.",
            ),
            confirmLabel = t("נתק ואפס", "Reset Device"),
            isDanger = true,
            onConfirm = {
                mainHandler.removeCallbacks(periodicSyncRunnable)
                DeviceOwnerHardening.clearHardening(this)
                ShomerAdminReceiver.deactivateAdmin(this)
                stopSafeProtectionService()
                prefs.clearPairing()
                ProgressiveSyncScheduler.cancel(this)
                renderScreen()
                ShomerStatusModal.show(
                    activity = this,
                    isHe = isHe,
                    title = t("המכשיר נותק", "Device Disconnected"),
                    subtitle = t("ההגנה המקומית הופסקה והמכשיר נותק מהחשבון.", "Local protection stopped and device disconnected."),
                )
            },
        )
    }

    private fun hasConflictingPrivateDns(): Boolean {
        return try {
            val mode = Settings.Global.getString(contentResolver, "private_dns_mode")
            mode.equals("hostname", ignoreCase = true)
        } catch (_: Exception) {
            false
        }
    }

    private fun isXiaomiOrPocoDevice(): Boolean {
        val m = "${Build.MANUFACTURER} ${Build.BRAND}".lowercase(Locale.US)
        return m.contains("xiaomi") || m.contains("poco") || m.contains("redmi")
    }

    private fun isBatteryOptimizationIgnored(): Boolean {
        if (prefs.batteryConfirmedByUser) return true
        return try {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return true
            pm.isIgnoringBatteryOptimizations(packageName)
        } catch (_: Exception) {
            true
        }
    }

    private fun requestIgnoreBatteryOptimizations() {
        openedBatterySettings = true
        try {
            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = Uri.parse("package:$packageName")
            }
            startActivity(intent)
        } catch (_: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            } catch (_: Exception) {
            }
        }
    }

    private fun isDeviceOwnerActive(): Boolean {
        return try {
            val dpm = getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            dpm?.isDeviceOwnerApp(packageName) == true
        } catch (_: Exception) {
            false
        }
    }

    /** Gamban Pillar 3: Device Admin anti-uninstall lock ([ShomerAdminReceiver]) is active. */
    private fun isDeviceAdminActive(): Boolean {
        return try {
            val dpm = getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            dpm?.isAdminActive(ComponentName(this, ShomerAdminReceiver::class.java)) == true
        } catch (_: Exception) {
            false
        }
    }

    /** 1-tap `ACTION_ADD_DEVICE_ADMIN` with a clear Hebrew/English explanation (Gamban-style). */
    private fun requestDeviceAdminActivation() {
        val explanation = t(
            "מונע הסרה לא מורשית של שומר+ — בדיוק כמו Gamban. לא נדרשת הרשאת מחיקת נתונים או איפוס סיסמה.",
            "Prevents unauthorized removal of Shomer+ — just like Gamban. No data-wipe or password-reset permissions are requested.",
        )
        val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
            putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, ComponentName(this@MainActivity, ShomerAdminReceiver::class.java))
            putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, explanation)
        }
        try {
            startActivity(intent)
        } catch (_: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS))
            } catch (_: Exception) {
                startActivity(Intent(Settings.ACTION_SETTINGS))
            }
        }
    }

    /** POCO/Xiaomi "restricted settings" escape hatch: App Info (⋮ → Allow restricted settings). */
    private fun openAppInfoSettings() {
        try {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        } catch (_: Exception) {
        }
    }

    /** 1-tap MIUI/HyperOS Autostart manager so Xiaomi/POCO never kills Shomer+ overnight. */
    private fun openXiaomiAutostartSettings() {
        try {
            val intent = Intent().apply {
                component = ComponentName(
                    "com.miui.securitycenter",
                    "com.miui.permcenter.autostart.AutoStartManagementActivity",
                )
            }
            startActivity(intent)
        } catch (_: Exception) {
            openAppInfoSettings()
        }
    }

    private fun isChannelGuardServiceEnabled(): Boolean {
        if (ChannelGuardService.isServiceConnected) return true
        val enabledServices = Settings.Secure.getString(
            contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
        ) ?: return false
        val listedInSettings = enabledServices.contains(ChannelGuardService::class.java.name, ignoreCase = true) ||
            enabledServices.contains("ChannelGuardService", ignoreCase = true)
        if (!listedInSettings) return false
        // Verify with AccessibilityManager so zombie/killed HyperOS services are NEVER reported as healthy
        val am = getSystemService(Context.ACCESSIBILITY_SERVICE) as? android.view.accessibility.AccessibilityManager
            ?: return false
        return try {
            am.getEnabledAccessibilityServiceList(android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
                .any { info ->
                    val id = info.id ?: ""
                    id.contains("ChannelGuardService", ignoreCase = true)
                }
        } catch (_: Exception) {
            false
        }
    }

    private fun canDrawOverlaysSafe(): Boolean = try {
        Settings.canDrawOverlays(this)
    } catch (_: Exception) {
        false
    }

    /**
     * Friendly Hebrew/English action card: Accessibility (via ProminentDisclosurePolicy modal) and
     * Draw Over Other Apps (ACTION_MANAGE_OVERLAY_PERMISSION) are required to block YouTube /
     * Netflix / Play Store BEFORE they open. Returns null when nothing is missing.
     */
    private fun buildAppLockPermissionCard(p: Palette): LinearLayout? {
        val state = AppLockPermissionGuidance.evaluate(
            isEnterpriseFlavor = BuildConfig.HAS_CHANNEL_GUARD,
            isPaired = prefs.isPaired,
            accessibilityEnabled = isChannelGuardServiceEnabled(),
            canDrawOverlays = canDrawOverlaysSafe(),
        )
        if (!state.showCard) return null
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = dir
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = roundedRect(fillColor = p.dangerBg, strokeColor = p.dangerBorder, radiusDp = 18)
            addView(
                TextView(this@MainActivity).apply {
                    text = if (isHe) AppLockPermissionGuidance.TITLE_HE else AppLockPermissionGuidance.TITLE_EN
                    textSize = 15f
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(p.dangerText)
                    textAlignment = View.TEXT_ALIGNMENT_VIEW_START
                },
            )
            addView(
                TextView(this@MainActivity).apply {
                    text = t(
                        "כדי שאפליקציות חסומות לא יספיקו להיפתח אפילו לשנייה, שומר+ צריך את ההרשאות הבאות. זה לוקח דקה.",
                        "So blocked apps never get even a second on screen, Shomer+ needs the permissions below. It takes a minute.",
                    )
                    textSize = 13f
                    setTextColor(p.textMuted)
                    textAlignment = View.TEXT_ALIGNMENT_VIEW_START
                    setPadding(0, dp(6), 0, dp(10))
                },
            )
            if (state.needsAccessibility) {
                addView(
                    makePrimaryButton(t("הפעל חסימת אפליקציות (נגישות)", "Enable App Blocking (Accessibility)"), p) {
                        openAccessibilitySettings()
                    },
                    lpWithBottomMargin(8),
                )
            }
            if (state.needsOverlay) {
                addView(
                    makeSecondaryButton(t("אשר «תצוגה מעל אפליקציות אחרות»", "Allow ‘Display over other apps’"), p) {
                        openOverlayPermissionSettings()
                    },
                    lpWithBottomMargin(0),
                )
            }
        }
    }

    private fun openOverlayPermissionSettings() {
        Toast.makeText(
            this,
            t("הפעל את שומר+ תחת «תצוגה מעל אפליקציות אחרות»", "Enable Shomer+ under ‘Display over other apps’"),
            Toast.LENGTH_LONG,
        ).show()
        try {
            startActivity(
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")),
            )
        } catch (_: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION))
            } catch (_: Exception) {
                startActivity(Intent(Settings.ACTION_SETTINGS))
            }
        }
    }

    private fun buildChannelGuardSummary(): String {
        val policyOn = prefs.blockWhatsAppChannels
        val serviceOn = isChannelGuardServiceEnabled()
        return when {
            !policyOn -> t("כבוי", "Off")
            serviceOn -> t("פעיל ומוגן ✓", "Active ✓")
            else -> t("דרוש אישור נגישות", "Needs Accessibility")
        }
    }

    private fun formatPolicyLevel(level: String): String = when (level.lowercase(Locale.ROOT)) {
        "kosher" -> t("עסקי כשר", "Kosher Business")
        "strict" -> t("ילדים מחמיר", "Strict Kids")
        "family" -> t("משפחה מוגנת", "Family Safe")
        "basic" -> t("הגנה בסיסית", "Essential Safety")
        "custom" -> t("מותאם אישית", "Custom Policy")
        else -> level.uppercase(Locale.ROOT)
    }

    private fun formatRequestStatus(status: String): String = when (status.lowercase(Locale.ROOT)) {
        "approved" -> t("אושרה ✓", "Approved ✓")
        "denied" -> t("נדחתה", "Denied")
        else -> t("ממתינה לאישור", "Pending")
    }

    private fun formatTimestamp(epochMs: Long): String {
        if (epochMs <= 0L) return t("טרם סונכרן", "Not synced yet")
        val fmt = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault())
        return fmt.format(Date(epochMs))
    }

    // ---- Flagship Shomer+ UI Builders ----

    private fun makeCard(p: Palette): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        val pad = dp(20)
        setPadding(pad, pad, pad, pad)
        background = roundedRect(fillColor = p.card, strokeColor = p.border, radiusDp = 20)
    }

    private fun sectionTitle(title: String, p: Palette): TextView = TextView(this).apply {
        text = title
        textSize = 15.5f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(p.textPrimary)
        setPadding(0, 0, 0, dp(8))
    }

    private fun divider(p: Palette, bottomMarginDp: Int = 0): View = View(this).apply {
        setBackgroundColor(p.border)
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(1),
        ).apply {
            if (bottomMarginDp > 0) bottomMargin = dp(bottomMarginDp)
        }
    }

    private fun keyValueRow(
        label: String,
        value: String,
        p: Palette,
        highlightValue: Boolean = false,
    ): LinearLayout {
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        return LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = dir
            setPadding(0, dp(11), 0, dp(11))
            addView(
                TextView(this@MainActivity).apply {
                    text = label
                    textSize = 13.5f
                    textAlignment = View.TEXT_ALIGNMENT_VIEW_START
                    setTextColor(p.textMuted)
                    layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                },
            )
            addView(
                TextView(this@MainActivity).apply {
                    text = value
                    textSize = 13.5f
                    textAlignment = View.TEXT_ALIGNMENT_VIEW_END
                    setTypeface(typeface, if (highlightValue) Typeface.BOLD else Typeface.NORMAL)
                    setTextColor(if (highlightValue) p.brand else p.textPrimary)
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { marginStart = dp(12) }
                },
            )
        }
    }

    private fun makeInput(
        p: Palette,
        hint: String,
        initialText: String,
        inputType: Int,
    ): EditText = EditText(this).apply {
        this.hint = hint
        setText(initialText)
        this.inputType = inputType
        textSize = 14.5f
        textAlignment = View.TEXT_ALIGNMENT_VIEW_START
        gravity = Gravity.CENTER_VERTICAL or Gravity.START
        setTextColor(p.textPrimary)
        setHintTextColor(p.textDim)
        setPadding(dp(14), dp(13), dp(14), dp(13))
        background = roundedRect(fillColor = p.inputBg, strokeColor = p.borderStrong, radiusDp = 12)
        isSingleLine = true
    }

    private fun makePrimaryButton(label: String, p: Palette, onClick: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 14.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.primaryBtnText)
            gravity = Gravity.CENTER
            setPadding(dp(18), dp(13), dp(18), dp(13))
            background = roundedRect(fillColor = p.primaryBtnBg, strokeColor = p.primaryBtnBg, radiusDp = 26)
            setOnClickListener { onClick() }
        }

    private fun makeSecondaryButton(label: String, p: Palette, onClick: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 13.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.secondaryBtnText)
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(12), dp(16), dp(12))
            background = roundedRect(fillColor = p.secondaryBtnBg, strokeColor = p.border, radiusDp = 14)
            setOnClickListener { onClick() }
        }

    private fun makeDangerButton(label: String, p: Palette, onClick: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 13.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.dangerText)
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(12), dp(16), dp(12))
            background = roundedRect(fillColor = p.dangerBg, strokeColor = p.dangerBorder, radiusDp = 14)
            setOnClickListener { onClick() }
        }

    private fun roundedRect(fillColor: Int, strokeColor: Int, radiusDp: Int): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(radiusDp).toFloat()
            setColor(fillColor)
            setStroke(dp(1), strokeColor)
        }

    private fun lpWithBottomMargin(bottomDp: Int): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply {
            bottomMargin = dp(bottomDp)
        }

    private fun lpWithTopMargin(topDp: Int): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply {
            topMargin = dp(topDp)
        }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
