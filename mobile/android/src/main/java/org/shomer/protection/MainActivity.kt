package org.shomer.protection

import android.Manifest
import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.InputType
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.shomer.android.ChannelGuardService
import org.shomer.android.DeviceOwnerHardening
import org.shomer.android.ShomerVpnService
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
    }

    private lateinit var prefs: ShomerPrefs
    private val ioExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    private lateinit var rootScroll: ScrollView
    private lateinit var rootContainer: LinearLayout
    private var statusBanner: TextView? = null
    private var isBusy: Boolean = false
    private var pairingTab: Int = 0 // 0 = Pairing Code, 1 = Account Sign In
    private var showAdvancedServer: Boolean = false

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
        renderScreen()

        if (prefs.isPaired) {
            DeviceOwnerHardening.applyHardening(
                context = this,
                lockFactoryReset = prefs.lockMode != "unlocked",
            )
            startSafeProtectionService()
        }
    }

    override fun onResume() {
        super.onResume()
        renderScreen()
        mainHandler.removeCallbacks(periodicSyncRunnable)
        if (prefs.isPaired) {
            syncPolicy(silent = true)
            mainHandler.postDelayed(periodicSyncRunnable, SYNC_INTERVAL_MS)
        }
    }

    override fun onPause() {
        super.onPause()
        mainHandler.removeCallbacks(periodicSyncRunnable)
    }

    override fun onDestroy() {
        mainHandler.removeCallbacks(periodicSyncRunnable)
        ioExecutor.shutdownNow()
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

    private fun requestAndStartLocalDnsVpn() {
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

        // Status / Error Banner
        val banner = TextView(this).apply {
            textSize = 13f
            setPadding(dp(14), dp(11), dp(14), dp(11))
            background = roundedRect(
                fillColor = if (isError) p.dangerBg else p.brandSoft,
                strokeColor = if (isError) p.dangerBorder else p.brand,
                radiusDp = 14,
            )
            setTextColor(if (isError) p.dangerText else p.brand)
            visibility = if (statusMessage.isNullOrBlank()) View.GONE else View.VISIBLE
            text = statusMessage ?: ""
        }
        statusBanner = banner
        rootContainer.addView(banner, lpWithBottomMargin(14))

        if (prefs.isPaired) {
            renderDashboard(p)
        } else {
            renderPairingScreen(p)
        }
    }

    private fun showBanner(message: String, isError: Boolean = false) {
        val p = palette()
        statusBanner?.apply {
            text = message
            setTextColor(if (isError) p.dangerText else p.brand)
            background = roundedRect(
                fillColor = if (isError) p.dangerBg else p.brandSoft,
                strokeColor = if (isError) p.dangerBorder else p.brand,
                radiusDp = 14,
            )
            visibility = View.VISIBLE
        }
    }

    private fun renderPairingScreen(p: Palette) {
        // Editorial Headline
        rootContainer.addView(
            TextView(this).apply {
                text = t("חיבור המכשיר להגנה", "Connect this device")
                textSize = 22f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textPrimary)
            },
            lpWithBottomMargin(6),
        )
        rootContainer.addView(
            TextView(this).apply {
                text = t(
                    "חבר את הטלפון לחשבון שלך כדי להפעיל סינון מקומי, חסימת ערוצי וואטסאפ וסנכרון אוטומטי.",
                    "Pair this phone to your account for on-device filtering, WhatsApp Channel Guard, and automatic sync.",
                )
                textSize = 13.5f
                setTextColor(p.textMuted)
            },
            lpWithBottomMargin(18),
        )

        // Segmented Pill Switcher: Pairing Code | Account Login
        val segContainer = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(4), dp(4), dp(4), dp(4))
            background = roundedRect(fillColor = p.cardSubtle, strokeColor = p.border, radiusDp = 14)
        }
        fun makeSegTab(label: String, idx: Int): TextView = TextView(this).apply {
            text = label
            textSize = 13f
            gravity = Gravity.CENTER
            setTypeface(typeface, if (pairingTab == idx) Typeface.BOLD else Typeface.NORMAL)
            setTextColor(if (pairingTab == idx) p.textPrimary else p.textMuted)
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = if (pairingTab == idx) {
                roundedRect(fillColor = p.card, strokeColor = p.borderStrong, radiusDp = 10)
            } else {
                null
            }
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener {
                pairingTab = idx
                renderScreen()
            }
        }
        segContainer.addView(makeSegTab(t("קוד חיבור", "Pairing Code"), 0))
        segContainer.addView(makeSegTab(t("כניסה לחשבון", "Account Sign In"), 1))
        rootContainer.addView(segContainer, lpWithBottomMargin(16))

        // Main Pairing Card
        val mainCard = makeCard(p)
        var serverInputRef: EditText? = null

        if (pairingTab == 0) {
            mainCard.addView(sectionTitle(t("הזן קוד חיבור מהדשבורד", "Enter pairing code"), p))
            mainCard.addView(
                TextView(this).apply {
                    text = t(
                        "צור קוד חיבור בלוח הבקרה באתר (לדוגמה: SHMR-7K4P) והזן אותו כאן.",
                        "Generate a pairing code in the web dashboard (e.g. SHMR-7K4P) and enter it below.",
                    )
                    textSize = 13f
                    setTextColor(p.textMuted)
                    setPadding(0, 0, 0, dp(12))
                },
            )
            val codeInput = makeInput(
                p = p,
                hint = "SHMR-XXXX",
                initialText = "",
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS,
            )
            mainCard.addView(codeInput, lpWithBottomMargin(14))

            mainCard.addView(
                makePrimaryButton(t("חבר והפעל הגנה", "Pair & Activate"), p) {
                    val server = serverInputRef?.text?.toString()?.trim().orEmpty().ifBlank { prefs.serverUrl }
                    val code = codeInput.text.toString().trim()
                    if (code.isEmpty()) {
                        showBanner(t("נא להזין קוד חיבור תקין", "Please enter a pairing code"), isError = true)
                        return@makePrimaryButton
                    }
                    performPairWithCode(server, code)
                },
            )
        } else {
            mainCard.addView(sectionTitle(t("התחברות עם אימייל וסיסמה", "Sign in with email & password"), p))
            val emailInput = makeInput(
                p = p,
                hint = t("אימייל (לדוגמה: name@example.com)", "Email (e.g. name@example.com)"),
                initialText = "",
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS,
            )
            mainCard.addView(emailInput, lpWithBottomMargin(10))

            val passwordInput = makeInput(
                p = p,
                hint = t("סיסמה", "Password"),
                initialText = "",
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD,
            )
            mainCard.addView(passwordInput, lpWithBottomMargin(10))

            val defaultDeviceName = "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}".trim()
            val deviceNameInput = makeInput(
                p = p,
                hint = t("שם המכשיר", "Device name"),
                initialText = defaultDeviceName.ifBlank { "Android" },
                inputType = InputType.TYPE_CLASS_TEXT,
            )
            mainCard.addView(deviceNameInput, lpWithBottomMargin(14))

            mainCard.addView(
                makePrimaryButton(t("התחבר וחבר מכשיר", "Sign In & Pair"), p) {
                    val server = serverInputRef?.text?.toString()?.trim().orEmpty().ifBlank { prefs.serverUrl }
                    val email = emailInput.text.toString().trim()
                    val password = passwordInput.text.toString()
                    val devName = deviceNameInput.text.toString().trim().ifBlank { "Android" }
                    if (email.isEmpty() || password.isEmpty()) {
                        showBanner(t("נא להזין אימייל וסיסמה", "Email and password are required"), isError = true)
                        return@makePrimaryButton
                    }
                    performLoginAndPair(server, email, password, devName)
                },
            )
        }

        // Collapsible Advanced Server Settings (clean by default!)
        val advToggle = TextView(this).apply {
            text = if (showAdvancedServer) {
                t("▲ הסתר הגדרות שרת מתקדמות", "▲ Hide advanced server settings")
            } else {
                t("▼ הגדרות שרת מתקדמות", "▼ Advanced server settings")
            }
            textSize = 12f
            setTextColor(p.textDim)
            setPadding(0, dp(16), 0, dp(4))
            setOnClickListener {
                showAdvancedServer = !showAdvancedServer
                renderScreen()
            }
        }
        mainCard.addView(advToggle)

        if (showAdvancedServer) {
            val serverUrlInput = makeInput(
                p = p,
                hint = ShomerPrefs.DEFAULT_SERVER_URL,
                initialText = prefs.serverUrl,
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI,
            )
            serverInputRef = serverUrlInput
            mainCard.addView(serverUrlInput, lpWithTopMargin(8))
        }

        rootContainer.addView(mainCard, lpWithBottomMargin(16))
    }

    private fun renderDashboard(p: Palette) {
        // Hero Protection Status Card
        val heroCard = makeCard(p)
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val txtDir = if (isHe) View.TEXT_DIRECTION_RTL else View.TEXT_DIRECTION_LTR

        val pillRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = dir
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { bottomMargin = dp(12) }
        }

        val statusPill = TextView(this).apply {
            text = t("● הגנה פעילה ומסונכרנת", "● Active & Synced")
            textSize = 12f
            textDirection = txtDir
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.brand)
            setPadding(dp(12), dp(5), dp(12), dp(5))
            background = roundedRect(fillColor = p.brandSoft, strokeColor = p.brand, radiusDp = 20)
        }
        pillRow.addView(statusPill)

        if (isDeviceOwnerActive()) {
            val ownerPill = TextView(this).apply {
                text = t("Device Owner פעיל ✓", "Device Owner Active ✓")
                textSize = 11.5f
                textDirection = txtDir
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.brand)
                setPadding(dp(10), dp(5), dp(10), dp(5))
                background = roundedRect(fillColor = p.cardSubtle, strokeColor = p.borderStrong, radiusDp = 20)
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { marginStart = dp(8) }
            }
            pillRow.addView(ownerPill)
        }
        heroCard.addView(pillRow)

        heroCard.addView(
            TextView(this).apply {
                text = formatPolicyLevel(prefs.policyLevel)
                textSize = 24f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textPrimary)
            },
        )
        heroCard.addView(
            TextView(this).apply {
                text = prefs.deviceName.ifBlank { t("מכשיר אנדרואיד", "Android Device") }
                textSize = 14f
                setTextColor(p.textMuted)
                setPadding(0, dp(2), 0, dp(16))
            },
        )

        // Clean Horizontal Key-Value Rows with Hairline Dividers
        heroCard.addView(divider(p))
        heroCard.addView(keyValueRow(t("גרסת מדיניות", "Policy Version"), "v${prefs.policyVersion}", p))
        heroCard.addView(divider(p))
        heroCard.addView(keyValueRow(t("סנכרון אחרון", "Last Synced"), formatTimestamp(prefs.lastSyncedAt), p))
        heroCard.addView(divider(p))
        heroCard.addView(
            keyValueRow(
                t("ערוצי WhatsApp", "WhatsApp Channels"),
                buildChannelGuardSummary(),
                p,
                highlightValue = isChannelGuardServiceEnabled() || !prefs.blockWhatsAppChannels,
            ),
        )
        heroCard.addView(divider(p))
        heroCard.addView(
            keyValueRow(
                t("חיפוש בטוח", "SafeSearch"),
                if (prefs.enforceSafeSearch) t("פעיל ✓", "Active ✓") else t("כבוי", "Off"),
                p,
                highlightValue = prefs.enforceSafeSearch,
            ),
        )

        if (prefs.latestRequestStatus.isNotBlank()) {
            heroCard.addView(divider(p))
            heroCard.addView(
                keyValueRow(
                    t("בקשה אחרונה", "Latest Request"),
                    formatRequestStatus(prefs.latestRequestStatus),
                    p,
                ),
            )
        }

        heroCard.addView(
            makePrimaryButton(t("סנכרן מדיניות עכשיו", "Sync Policy Now"), p) {
                syncPolicy(silent = false)
            },
            lpWithTopMargin(18),
        )
        rootContainer.addView(heroCard, lpWithBottomMargin(16))

        // Device Protections Card
        val guardCard = makeCard(p)
        guardCard.addView(sectionTitle(t("הגנות המכשיר", "Device Protections"), p))
        val vpnLive = ShomerVpnService.isVpnActive
        val blockedCount = prefs.blockedDomains.size
        val blockedQueries = prefs.blockedCount
        guardCard.addView(
            TextView(this).apply {
                text = if (vpnLive) {
                    t(
                        "סינון DNS מקומי פעיל ✓ · אוכף $blockedCount דומיינים חסומים ($blockedQueries חסימות במכשיר).",
                        "Local DNS filter active ✓ · Enforcing $blockedCount blocked domains ($blockedQueries local blocks).",
                    )
                } else {
                    t(
                        "כדי לחסום אתרים מהדשבורד (טיקטוק, אינסטגרם, יוטיוב ורשימות אישיות) יש להפעיל את סינון ה-VPN המקומי בלחיצה אחת.",
                        "Activate the 1-tap local DNS VPN to enforce TikTok, Instagram, YouTube & custom dashboard blocks.",
                    )
                }
                textSize = 13f
                setTextColor(if (vpnLive) p.brand else p.textMuted)
                setPadding(0, 0, 0, dp(14))
            },
        )

        if (!vpnLive) {
            guardCard.addView(
                makePrimaryButton(t("הפעל סינון שומר+ עכשיו", "Activate Shomer+ Filter Now"), p) {
                    requestAndStartLocalDnsVpn()
                },
                lpWithBottomMargin(10),
            )
        } else {
            guardCard.addView(
                makeSecondaryButton(t("סינון מקומי פעיל ✓ (רענן חוקים)", "Local Filter Active ✓ (Reload Rules)"), p) {
                    syncPolicy(silent = false)
                },
                lpWithBottomMargin(10),
            )
        }

        val dnsBtnLabel = if (DeviceOwnerHardening.isDeviceOwner(this)) {
            t("Private DNS נעול אוטומטית ✓", "Private DNS Auto-Locked ✓")
        } else {
            t("הגדרת Private DNS במכשיר", "Configure Private DNS")
        }
        guardCard.addView(
            makeSecondaryButton(dnsBtnLabel, p) {
                openPrivateDnsSettings()
            },
            lpWithBottomMargin(10),
        )

        if (BuildConfig.HAS_CHANNEL_GUARD) {
            val channelGuardActive = isChannelGuardServiceEnabled()
            val channelBtnLabel = if (channelGuardActive) {
                t("חסימת ערוצי WhatsApp פעילה ✓", "WhatsApp Channel Guard Active ✓")
            } else {
                t("הפעל חסימת ערוצי WhatsApp", "Enable WhatsApp Channel Guard")
            }
            guardCard.addView(
                makeSecondaryButton(channelBtnLabel, p) {
                    openAccessibilitySettings()
                },
                lpWithBottomMargin(10),
            )
        }

        guardCard.addView(
            makeSecondaryButton(t("שליחת בקשת פתיחה למנהל", "Request Unlock from Guardian"), p) {
                showUnlockRequestDialog()
            },
        )
        rootContainer.addView(guardCard, lpWithBottomMargin(16))

        // Quiet Emergency Reset Section
        val resetCard = makeCard(p)
        resetCard.addView(sectionTitle(t("חירום וניתוק", "Emergency & Disconnect"), p))
        resetCard.addView(
            TextView(this).apply {
                text = t(
                    "במקרה חירום ניתן לנתק את המכשיר ולאפס את ההגנה המקומית בלחיצה אחת.",
                    "In an emergency, disconnect this device and reset local protection in one tap.",
                )
                textSize = 12.5f
                setTextColor(p.textDim)
                setPadding(0, 0, 0, dp(12))
            },
        )
        resetCard.addView(
            makeDangerButton(t("ניתוק ואיפוס חירום", "Disconnect & Emergency Reset"), p) {
                confirmDisconnectAndReset()
            },
        )
        rootContainer.addView(resetCard)
    }

    private fun performPairWithCode(serverUrl: String, code: String) {
        if (isBusy) return
        isBusy = true
        showBanner(t("מתחבר לשרת שומר+...", "Connecting to Shomer+..."))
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
                    startSafeProtectionService()
                    renderScreen(t("המכשיר חובר בהצלחה!", "Device paired successfully!"))
                    syncPolicy(silent = true)
                    requestAndStartLocalDnsVpn()
                    mainHandler.removeCallbacks(periodicSyncRunnable)
                    mainHandler.postDelayed(periodicSyncRunnable, SYNC_INTERVAL_MS)
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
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
        showBanner(t("מתחבר לחשבון...", "Signing in & pairing..."))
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
                    startSafeProtectionService()
                    renderScreen(t("המכשיר חובר בהצלחה!", "Paired ${result.deviceName}"))
                    syncPolicy(silent = true)
                    requestAndStartLocalDnsVpn()
                    mainHandler.removeCallbacks(periodicSyncRunnable)
                    mainHandler.postDelayed(periodicSyncRunnable, SYNC_INTERVAL_MS)
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    showBanner(t("שגיאת התחברות: ${e.message ?: "נכשל"}", "Sign in failed: ${e.message ?: "Error"}"), isError = true)
                }
            }
        }
    }

    private fun syncPolicy(silent: Boolean) {
        if (!prefs.isPaired || isBusy) return
        isBusy = true
        if (!silent) {
            showBanner(t("מסנכרן מדיניות...", "Syncing policy..."))
        }
        val server = prefs.serverUrl
        val token = prefs.deviceToken
        ioExecutor.execute {
            try {
                val synced = ShomerApiClient.fetchPolicy(server, token)
                prefs.savePolicySync(synced)
                mainHandler.post {
                    isBusy = false
                    DeviceOwnerHardening.applyHardening(
                        context = this,
                        lockFactoryReset = prefs.lockMode != "unlocked",
                    )
                    startSafeProtectionService()
                    val msg = if (silent) null else t("המדיניות סונכרנה בהצלחה (v${synced.policyVersion})", "Policy synced (v${synced.policyVersion})")
                    renderScreen(statusMessage = msg, isError = false)
                }
            } catch (e: ShomerApiException) {
                mainHandler.post {
                    isBusy = false
                    if (!silent) {
                        showBanner(t("שגיאת סנכרון (${e.statusCode})", "Sync error (${e.statusCode})"), isError = true)
                    }
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    if (!silent) {
                        showBanner(t("שגיאת רשת — נסה שוב", "Network error — please retry"), isError = true)
                    }
                }
            }
        }
    }

    private fun openPrivateDnsSettings() {
        val dnsHost = ShomerVpnService.RECOMMENDED_PRIVATE_DNS_HOST
        val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        clipboard?.setPrimaryClip(ClipData.newPlainText("Shomer Private DNS", dnsHost))
        Toast.makeText(
            this,
            t("הכתובת הועתקה: $dnsHost — הדבק ב-Private DNS", "Copied: $dnsHost — paste into Private DNS"),
            Toast.LENGTH_LONG,
        ).show()
        try {
            startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS))
        } catch (_: Exception) {
            startActivity(Intent(Settings.ACTION_SETTINGS))
        }
    }

    private fun openAccessibilitySettings() {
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

    private fun showUnlockRequestDialog() {
        val input = EditText(this).apply {
            hint = t("לדוגמה: צריך לפתוח אתר לעבודה", "e.g. Need work website unblocked")
            setPadding(dp(18), dp(14), dp(18), dp(14))
        }
        AlertDialog.Builder(this)
            .setTitle(t("בקשת פתיחה / אישור", "Request Unlock"))
            .setMessage(t("הבקשה תישלח ישירות ללוח הבקרה של מנהל החשבון.", "This request will appear in your guardian's Dashboard."))
            .setView(input)
            .setPositiveButton(t("שלח בקשה", "Submit")) { _, _ ->
                val reason = input.text.toString().trim().ifBlank { t("בקשת פתיחה", "Policy change request") }
                submitUnlockRequest(reason)
            }
            .setNegativeButton(t("ביטול", "Cancel"), null)
            .show()
    }

    private fun submitUnlockRequest(reason: String) {
        if (!prefs.isPaired || isBusy) return
        isBusy = true
        showBanner(t("שולח בקשה...", "Submitting request..."))
        val server = prefs.serverUrl
        val token = prefs.deviceToken
        ioExecutor.execute {
            try {
                val created = ShomerApiClient.submitUnlockRequest(server, token, reason)
                prefs.latestRequestStatus = created.status
                prefs.latestRequestReason = created.reason
                mainHandler.post {
                    isBusy = false
                    renderScreen(t("הבקשה נשלחה בהצלחה למנהל החשבון", "Unlock request sent to guardian"))
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    showBanner(t("שליחת הבקשה נכשלה", "Failed to submit request"), isError = true)
                }
            }
        }
    }

    private fun confirmDisconnectAndReset() {
        AlertDialog.Builder(this)
            .setTitle(t("ניתוק ואיפוס חירום", "Emergency Reset"))
            .setMessage(t("פעולה זו תנתק את המכשיר מהחשבון ותפסיק את ההגנה המקומית.", "This disconnects the device and stops local protection."))
            .setPositiveButton(t("נתק ואפס", "Reset")) { _, _ ->
                mainHandler.removeCallbacks(periodicSyncRunnable)
                DeviceOwnerHardening.clearHardening(this)
                stopSafeProtectionService()
                prefs.clearPairing()
                renderScreen(t("המכשיר נותק והשירות אופס בהצלחה", "Disconnected & reset successfully"))
            }
            .setNegativeButton(t("ביטול", "Cancel"), null)
            .show()
    }

    private fun isDeviceOwnerActive(): Boolean {
        return try {
            val dpm = getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            dpm?.isDeviceOwnerApp(packageName) == true
        } catch (_: Exception) {
            false
        }
    }

    private fun isChannelGuardServiceEnabled(): Boolean {
        val enabledServices = Settings.Secure.getString(
            contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
        ) ?: return false
        val target = ChannelGuardService::class.java.name
        return enabledServices.contains(target, ignoreCase = true) ||
            enabledServices.contains("ChannelGuardService", ignoreCase = true)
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

    private fun divider(p: Palette): View = View(this).apply {
        setBackgroundColor(p.border)
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1))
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
