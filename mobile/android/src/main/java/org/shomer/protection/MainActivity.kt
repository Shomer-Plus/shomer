package org.shomer.protection

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.InputType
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
import org.shomer.android.ChannelGuardService
import org.shomer.android.ShomerVpnService
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    companion object {
        private const val REQ_POST_NOTIFICATIONS = 2001
        private const val SYNC_INTERVAL_MS = 60_000L
    }

    private lateinit var prefs: ShomerPrefs
    private val ioExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    private lateinit var rootScroll: ScrollView
    private lateinit var rootContainer: LinearLayout
    private var statusBanner: TextView? = null
    private var isBusy: Boolean = false

    private val periodicSyncRunnable = object : Runnable {
        override fun run() {
            if (prefs.isPaired && !isBusy) {
                syncPolicy(silent = true)
            }
            mainHandler.postDelayed(this, SYNC_INTERVAL_MS)
        }
    }

    private data class Palette(
        val bg: Int,
        val card: Int,
        val cardBorder: Int,
        val inputBg: Int,
        val textPrimary: Int,
        val textSecondary: Int,
        val accent: Int,
        val accentDark: Int,
        val secondaryBtnBg: Int,
        val secondaryBtnText: Int,
        val dangerBg: Int,
        val dangerText: Int,
        val badgeBg: Int,
        val badgeText: Int,
    )

    private fun palette(): Palette {
        val nightMode = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        val isDark = nightMode == Configuration.UI_MODE_NIGHT_YES
        return if (isDark) {
            Palette(
                bg = Color.parseColor("#0B0F14"),
                card = Color.parseColor("#131A22"),
                cardBorder = Color.parseColor("#243040"),
                inputBg = Color.parseColor("#0F151C"),
                textPrimary = Color.parseColor("#F1F5F9"),
                textSecondary = Color.parseColor("#94A3B8"),
                accent = Color.parseColor("#10B981"),
                accentDark = Color.parseColor("#059669"),
                secondaryBtnBg = Color.parseColor("#1E293B"),
                secondaryBtnText = Color.parseColor("#E2E8F0"),
                dangerBg = Color.parseColor("#3B161C"),
                dangerText = Color.parseColor("#FCA5A5"),
                badgeBg = Color.parseColor("#064E3B"),
                badgeText = Color.parseColor("#6EE7B7"),
            )
        } else {
            Palette(
                bg = Color.parseColor("#F7F8FA"),
                card = Color.parseColor("#FFFFFF"),
                cardBorder = Color.parseColor("#E2E8F0"),
                inputBg = Color.parseColor("#F8FAFC"),
                textPrimary = Color.parseColor("#0F172A"),
                textSecondary = Color.parseColor("#475569"),
                accent = Color.parseColor("#059669"),
                accentDark = Color.parseColor("#047857"),
                secondaryBtnBg = Color.parseColor("#F1F5F9"),
                secondaryBtnText = Color.parseColor("#0F172A"),
                dangerBg = Color.parseColor("#FEF2F2"),
                dangerText = Color.parseColor("#B91C1C"),
                badgeBg = Color.parseColor("#D1FAE5"),
                badgeText = Color.parseColor("#065F46"),
            )
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = ShomerPrefs(this)

        rootScroll = ScrollView(this).apply {
            isFillViewport = true
            layoutDirection = View.LAYOUT_DIRECTION_LOCALE
        }
        rootContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = dp(20)
            setPadding(pad, dp(24), pad, dp(32))
            layoutDirection = View.LAYOUT_DIRECTION_LOCALE
        }
        rootScroll.addView(rootContainer)
        setContentView(rootScroll)

        requestNotificationPermissionIfNeeded()
        renderScreen()

        if (prefs.isPaired) {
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
            val intent = Intent(this, ShomerVpnService::class.java)
            ContextCompat.startForegroundService(this, intent)
        } catch (_: Exception) {
            // Do not crash if background start restrictions apply; notification updates on next foreground start.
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
        rootScroll.setBackgroundColor(p.bg)
        rootContainer.removeAllViews()

        // Brand Header
        rootContainer.addView(
            TextView(this).apply {
                text = "שומר · Shomer"
                textSize = 26f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.accent)
            },
        )
        rootContainer.addView(
            TextView(this).apply {
                text = if (prefs.isPaired) {
                    "הגנה פעילה ומסונכרנת · Connected Protection"
                } else {
                    "הגנת תוכן חכמה לאנדרואיד · Smart Content Protection"
                }
                textSize = 14f
                setTextColor(p.textSecondary)
                setPadding(0, dp(4), 0, dp(16))
            },
        )

        // Status / Error Banner
        val banner = TextView(this).apply {
            textSize = 13f
            setPadding(dp(14), dp(10), dp(14), dp(10))
            background = roundedRect(
                fillColor = if (isError) p.dangerBg else p.badgeBg,
                strokeColor = if (isError) p.dangerText else p.accent,
                radiusDp = 12,
            )
            setTextColor(if (isError) p.dangerText else p.badgeText)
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
            setTextColor(if (isError) p.dangerText else p.badgeText)
            background = roundedRect(
                fillColor = if (isError) p.dangerBg else p.badgeBg,
                strokeColor = if (isError) p.dangerText else p.accent,
                radiusDp = 12,
            )
            visibility = View.VISIBLE
        }
    }

    private fun renderPairingScreen(p: Palette) {
        // Card 1: Server URL
        val serverCard = makeCard(p)
        serverCard.addView(sectionTitle("שרת בקרה · Control Plane Server", p))
        val serverUrlInput = makeInput(
            p = p,
            hint = ShomerPrefs.DEFAULT_SERVER_URL,
            initialText = prefs.serverUrl,
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI,
        )
        serverCard.addView(serverUrlInput, lpWithBottomMargin(4))
        serverCard.addView(
            TextView(this).apply {
                text = "ברירת מחדל: https://shomer-plus.onrender.com (או כתובת השרת המשפחתי שלך)"
                textSize = 12f
                setTextColor(p.textSecondary)
            },
        )
        rootContainer.addView(serverCard, lpWithBottomMargin(14))

        // Card 2: Pair with Code (SHMR-XXXX)
        val codeCard = makeCard(p)
        codeCard.addView(sectionTitle("חיבור עם קוד · Pair with Code", p))
        codeCard.addView(
            TextView(this).apply {
                text = "הזן את קוד החיבור מלוח הבקרה של שומר (לדוגמה: SHMR-7K4P)"
                textSize = 13f
                setTextColor(p.textSecondary)
                setPadding(0, 0, 0, dp(10))
            },
        )
        val codeInput = makeInput(
            p = p,
            hint = "SHMR-XXXX",
            initialText = "",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS,
        )
        codeCard.addView(codeInput, lpWithBottomMargin(12))

        val pairCodeBtn = makePrimaryButton("חבר מכשיר · Pair Device", p) {
            val server = serverUrlInput.text.toString().trim()
            val code = codeInput.text.toString().trim()
            if (code.isEmpty()) {
                showBanner("נא להזין קוד חיבור (SHMR-XXXX) · Enter a pairing code", isError = true)
                return@makePrimaryButton
            }
            performPairWithCode(server, code)
        }
        codeCard.addView(pairCodeBtn)
        rootContainer.addView(codeCard, lpWithBottomMargin(14))

        // Card 3: Email & Password Login
        val loginCard = makeCard(p)
        loginCard.addView(sectionTitle("התחברות עם חשבון משפחתי · Family Sign In", p))
        val emailInput = makeInput(
            p = p,
            hint = "Email (e.g. parent@example.com)",
            initialText = "",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS,
        )
        loginCard.addView(emailInput, lpWithBottomMargin(10))

        val passwordInput = makeInput(
            p = p,
            hint = "Password · סיסמה",
            initialText = "",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD,
        )
        loginCard.addView(passwordInput, lpWithBottomMargin(10))

        val defaultDeviceName = "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}".trim()
        val deviceNameInput = makeInput(
            p = p,
            hint = "Device Name · שם המכשיר",
            initialText = defaultDeviceName.ifBlank { "Android Device" },
            inputType = InputType.TYPE_CLASS_TEXT,
        )
        loginCard.addView(deviceNameInput, lpWithBottomMargin(12))

        val loginBtn = makeSecondaryButton("התחבר וחבר מכשיר · Sign In & Pair", p) {
            val server = serverUrlInput.text.toString().trim()
            val email = emailInput.text.toString().trim()
            val password = passwordInput.text.toString()
            val devName = deviceNameInput.text.toString().trim().ifBlank { "Android Device" }
            if (email.isEmpty() || password.isEmpty()) {
                showBanner("נא להזין אימייל וסיסמה · Email and password are required", isError = true)
                return@makeSecondaryButton
            }
            performLoginAndPair(server, email, password, devName)
        }
        loginCard.addView(loginBtn)
        rootContainer.addView(loginCard, lpWithBottomMargin(14))
    }

    private fun renderDashboard(p: Palette) {
        // Card 1: Live Policy Status
        val statusCard = makeCard(p)
        statusCard.addView(sectionTitle("סטטוס מכשיר · Device Status", p))

        statusCard.addView(infoRow("מכשיר · Device", prefs.deviceName.ifBlank { "Android Device" }, p))
        statusCard.addView(
            infoRow(
                "רמת הגנה · Protection Level",
                formatPolicyLevel(prefs.policyLevel),
                p,
                highlight = true,
            ),
        )
        statusCard.addView(infoRow("גרסת מדיניות · Policy Version", "v${prefs.policyVersion}", p))
        statusCard.addView(infoRow("סנכרון אחרון · Last Synced", formatTimestamp(prefs.lastSyncedAt), p))
        statusCard.addView(
            infoRow(
                "חסימת ערוצי WhatsApp · Channel Guard",
                buildChannelGuardSummary(),
                p,
            ),
        )
        statusCard.addView(
            infoRow(
                "חיפוש בטוח · SafeSearch",
                if (prefs.enforceSafeSearch) "פעיל · Enabled" else "כבוי · Off",
                p,
            ),
        )
        if (prefs.latestRequestStatus.isNotBlank()) {
            statusCard.addView(
                infoRow(
                    "בקשת שחרור אחרונה · Latest Request",
                    "${prefs.latestRequestStatus.uppercase()} (${prefs.latestRequestReason})",
                    p,
                ),
            )
        }

        val syncBtn = makePrimaryButton("סנכרן עכשיו · Sync Now", p) {
            syncPolicy(silent = false)
        }
        statusCard.addView(syncBtn, lpWithTopMargin(12))
        rootContainer.addView(statusCard, lpWithBottomMargin(14))

        // Card 2: Safe Android Protections (Private DNS + WhatsApp Channel Guard)
        val guardCard = makeCard(p)
        guardCard.addView(sectionTitle("הגנות אנדרואיד בטוחות · Android Protections", p))
        guardCard.addView(
            TextView(this).apply {
                text = "שומר מגן על האינטרנט באמצעות Private DNS מובנה (ללא חסימת רשת) וחסימת ערוצי WhatsApp."
                textSize = 13f
                setTextColor(p.textSecondary)
                setPadding(0, 0, 0, dp(10))
            },
        )

        guardCard.addView(
            makePrimaryButton("הגדרות Private DNS · Open Private DNS Settings", p) {
                openPrivateDnsSettings()
            },
            lpWithBottomMargin(10),
        )

        val channelGuardActive = isChannelGuardServiceEnabled()
        val channelBtnLabel = if (channelGuardActive) {
            "חסימת ערוצי WhatsApp פעילה ✓ · Channel Guard Settings"
        } else {
            "הפעל חסימת ערוצי WhatsApp · Enable WhatsApp Channel Guard"
        }
        guardCard.addView(
            makeSecondaryButton(channelBtnLabel, p) {
                openAccessibilitySettings()
            },
            lpWithBottomMargin(10),
        )

        guardCard.addView(
            makeSecondaryButton("בקשת שחרור · Request Unlock", p) {
                showUnlockRequestDialog()
            },
        )
        rootContainer.addView(guardCard, lpWithBottomMargin(14))

        // Card 3: Emergency Reset / Disconnect
        val resetCard = makeCard(p)
        resetCard.addView(sectionTitle("איפוס וניתוק · Disconnect & Emergency Reset", p))
        resetCard.addView(
            TextView(this).apply {
                text = "מנתק את המכשיר, מפסיק את השירות המקומי ומבטיח גישה מלאה לאינטרנט."
                textSize = 12f
                setTextColor(p.textSecondary)
                setPadding(0, 0, 0, dp(10))
            },
        )
        resetCard.addView(
            makeDangerButton("ניתוק / איפוס חירום · Disconnect / Emergency Reset", p) {
                confirmDisconnectAndReset()
            },
        )
        rootContainer.addView(resetCard, lpWithBottomMargin(14))
    }

    private fun performPairWithCode(serverUrl: String, code: String) {
        if (isBusy) return
        isBusy = true
        showBanner("מתחבר לשרת שומר... · Pairing device...")
        ioExecutor.execute {
            try {
                val result = ShomerApiClient.pairWithCode(serverUrl, code)
                prefs.savePairing(serverUrl, result)
                mainHandler.post {
                    isBusy = false
                    startSafeProtectionService()
                    renderScreen("המכשיר חובר בהצלחה! · Paired ${result.deviceName}")
                    mainHandler.removeCallbacks(periodicSyncRunnable)
                    mainHandler.postDelayed(periodicSyncRunnable, SYNC_INTERVAL_MS)
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    showBanner("שגיאת חיבור: ${e.message ?: "Pairing failed"}", isError = true)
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
        showBanner("מתחבר לחשבון... · Signing in & pairing...")
        ioExecutor.execute {
            try {
                val result = ShomerApiClient.loginAndPair(serverUrl, email, password, deviceName)
                prefs.savePairing(serverUrl, result)
                mainHandler.post {
                    isBusy = false
                    startSafeProtectionService()
                    val familyLabel = result.familyName?.let { " ($it)" } ?: ""
                    renderScreen("חובר בהצלחה$familyLabel · Paired ${result.deviceName}")
                    mainHandler.removeCallbacks(periodicSyncRunnable)
                    mainHandler.postDelayed(periodicSyncRunnable, SYNC_INTERVAL_MS)
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    showBanner("שגיאת התחברות: ${e.message ?: "Sign in failed"}", isError = true)
                }
            }
        }
    }

    private fun syncPolicy(silent: Boolean) {
        if (!prefs.isPaired || isBusy) return
        isBusy = true
        if (!silent) {
            showBanner("מסנכרן מדיניות... · Syncing policy...")
        }
        val server = prefs.serverUrl
        val token = prefs.deviceToken
        ioExecutor.execute {
            try {
                val synced = ShomerApiClient.fetchPolicy(server, token)
                prefs.savePolicySync(synced)
                mainHandler.post {
                    isBusy = false
                    startSafeProtectionService()
                    val msg = if (silent) null else "סונכרן בהצלחה (v${synced.policyVersion}) · Policy synced"
                    renderScreen(statusMessage = msg, isError = false)
                }
            } catch (e: ShomerApiException) {
                mainHandler.post {
                    isBusy = false
                    if (!silent) {
                        showBanner("שגיאת סנכרון (${e.statusCode}): ${e.message}", isError = true)
                    }
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    if (!silent) {
                        showBanner("שגיאת רשת: ${e.message ?: "Network error"}", isError = true)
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
            "הועתק ללוח: $dnsHost — בחר Private DNS והדבק",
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
            "הפעל את שומר (Shomer) ברשימת שירותי הנגישות · Enable Shomer Accessibility",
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
            hint = "סיבת הבקשה · Reason (e.g. Need app for work)"
            setPadding(dp(16), dp(12), dp(16), dp(12))
        }
        AlertDialog.Builder(this)
            .setTitle("בקשת שחרור · Request Unlock")
            .setMessage("הבקשה תישלח למנהל המשפחה בלוח הבקרה של שומר.")
            .setView(input)
            .setPositiveButton("שלח · Submit") { _, _ ->
                val reason = input.text.toString().trim().ifBlank { "Policy change request" }
                submitUnlockRequest(reason)
            }
            .setNegativeButton("ביטול · Cancel", null)
            .show()
    }

    private fun submitUnlockRequest(reason: String) {
        if (!prefs.isPaired || isBusy) return
        isBusy = true
        showBanner("שולח בקשה... · Submitting unlock request...")
        val server = prefs.serverUrl
        val token = prefs.deviceToken
        ioExecutor.execute {
            try {
                val created = ShomerApiClient.submitUnlockRequest(server, token, reason)
                prefs.latestRequestStatus = created.status
                prefs.latestRequestReason = created.reason
                mainHandler.post {
                    isBusy = false
                    renderScreen("הבקשה נשלחה להורה/מנהל · Unlock request submitted (${created.status})")
                }
            } catch (e: Exception) {
                mainHandler.post {
                    isBusy = false
                    showBanner("שליחת הבקשה נכשלה: ${e.message}", isError = true)
                }
            }
        }
    }

    private fun confirmDisconnectAndReset() {
        AlertDialog.Builder(this)
            .setTitle("ניתוק ואיפוס חירום · Emergency Reset")
            .setMessage("פעולה זו תנתק את המכשיר מלוח הבקרה ותעצור את שירות שומר המקומי.")
            .setPositiveButton("נתק ואפס · Reset") { _, _ ->
                mainHandler.removeCallbacks(periodicSyncRunnable)
                stopSafeProtectionService()
                prefs.clearPairing()
                renderScreen("המכשיר נותק והשירות אופס בהצלחה · Disconnected & reset")
            }
            .setNegativeButton("ביטול · Cancel", null)
            .show()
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
            !policyOn -> "כבוי במדיניות · Disabled by policy"
            serviceOn -> "פעיל ומגן · Active ✓"
            else -> "נדרש אישור נגישות · Enable Accessibility"
        }
    }

    private fun formatPolicyLevel(level: String): String = when (level.lowercase(Locale.ROOT)) {
        "kosher" -> "כשר · KOSHER"
        "strict" -> "מחמיר · STRICT"
        "family" -> "משפחתי · FAMILY"
        "basic" -> "בסיסי · BASIC"
        "custom" -> "מותאם · CUSTOM"
        else -> level.uppercase(Locale.ROOT)
    }

    private fun formatTimestamp(epochMs: Long): String {
        if (epochMs <= 0L) return "טרם סונכרן · Never"
        val fmt = SimpleDateFormat("dd/MM/yyyy HH:mm:ss", Locale.getDefault())
        return fmt.format(Date(epochMs))
    }

    // ---- Lightweight UI Builders ----

    private fun makeCard(p: Palette): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        val pad = dp(18)
        setPadding(pad, pad, pad, pad)
        background = roundedRect(fillColor = p.card, strokeColor = p.cardBorder, radiusDp = 18)
    }

    private fun sectionTitle(title: String, p: Palette): TextView = TextView(this).apply {
        text = title
        textSize = 16f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(p.textPrimary)
        setPadding(0, 0, 0, dp(10))
    }

    private fun infoRow(label: String, value: String, p: Palette, highlight: Boolean = false): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(4), 0, dp(8))
            addView(
                TextView(this@MainActivity).apply {
                    text = label
                    textSize = 12f
                    setTextColor(p.textSecondary)
                },
            )
            addView(
                TextView(this@MainActivity).apply {
                    text = value
                    textSize = 15f
                    setTypeface(typeface, if (highlight) Typeface.BOLD else Typeface.NORMAL)
                    setTextColor(if (highlight) p.accent else p.textPrimary)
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
        textSize = 15f
        setTextColor(p.textPrimary)
        setHintTextColor(p.textSecondary)
        setPadding(dp(14), dp(12), dp(14), dp(12))
        background = roundedRect(fillColor = p.inputBg, strokeColor = p.cardBorder, radiusDp = 12)
        isSingleLine = true
    }

    private fun makePrimaryButton(label: String, p: Palette, onClick: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 15f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(13), dp(16), dp(13))
            background = roundedRect(fillColor = p.accent, strokeColor = p.accentDark, radiusDp = 24)
            setOnClickListener { onClick() }
        }

    private fun makeSecondaryButton(label: String, p: Palette, onClick: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 14f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.secondaryBtnText)
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(12), dp(16), dp(12))
            background = roundedRect(fillColor = p.secondaryBtnBg, strokeColor = p.cardBorder, radiusDp = 24)
            setOnClickListener { onClick() }
        }

    private fun makeDangerButton(label: String, p: Palette, onClick: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 14f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.dangerText)
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(12), dp(16), dp(12))
            background = roundedRect(fillColor = p.dangerBg, strokeColor = p.dangerText, radiusDp = 24)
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
