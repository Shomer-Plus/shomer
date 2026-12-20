package org.shomer.protection

import android.content.Context
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import org.shomer.android.ProtectionChecklist

/**
 * Guided Auto-Advancing Gamban 3-Pillar Setup Wizard:
 * Shows ONE clear step at a time with a progress bar and automatically advances onResume()
 * the instant each permission is granted, with an optional toggle to view all steps.
 *
 * Steps (same order as the dashboard hero CTA, see [ProtectionChecklist.Step]):
 * VPN -> Accessibility -> Overlay -> Device Admin -> Battery -> Private DNS.
 * The Chrome CA certificate is intentionally NOT a step (it caused "Your connection is not private").
 */
object OnboardingPermissionsCard {

    data class State(
        val vpnActive: Boolean,
        val batteryUnrestricted: Boolean,
        val privateDnsClean: Boolean,
        val appGuardActive: Boolean = true,
        val overlayGranted: Boolean = true,
        val deviceAdminActive: Boolean = true,
        val hasChannelGuard: Boolean = true,
    ) {
        val checklist: ProtectionChecklist.State
            get() = ProtectionChecklist.evaluate(
                hasChannelGuard = hasChannelGuard,
                vpnLive = vpnActive,
                accessibilityEnabled = appGuardActive,
                overlayGranted = overlayGranted,
                deviceAdminActive = deviceAdminActive,
                batteryUnrestricted = batteryUnrestricted,
                privateDnsClean = privateDnsClean,
            )
        val completedCount: Int
            get() = checklist.completedCount
        val totalCount: Int
            get() = checklist.totalCount
        val allDone: Boolean
            get() = checklist.fullyProtected
    }

    private data class WizardStep(
        val index: Int,
        val done: Boolean,
        val title: String,
        val subtitle: String,
        val ctaLabel: String,
        val badgeDoneLabel: String,
        val badgePendingLabel: String,
        val onAction: () -> Unit,
    )

    fun build(
        context: Context,
        p: ShomerTheme.Palette,
        isHe: Boolean,
        state: State,
        showAllSteps: Boolean = false,
        onToggleShowAll: () -> Unit = {},
        onActivateVpn: () -> Unit,
        onRequestBattery: () -> Unit,
        onOpenPrivateDns: () -> Unit,
        onEnableAppGuard: () -> Unit = {},
        onGrantOverlay: () -> Unit = {},
        onActivateDeviceAdmin: () -> Unit = {},
    ): View {
        fun t(he: String, en: String) = if (isHe) he else en
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val txtDir = if (isHe) View.TEXT_DIRECTION_RTL else View.TEXT_DIRECTION_LTR

        if (state.allDone) {
            return View(context).apply { visibility = View.GONE }
        }

        val checklist = state.checklist
        val steps = checklist.requiredSteps.mapIndexed { idx, step ->
            val index = idx + 1
            val done = checklist.isDone(step)
            when (step) {
                ProtectionChecklist.Step.VPN -> WizardStep(
                    index = index,
                    done = done,
                    title = t("הפעלת הגנת רשת (VPN מקומי)", "Enable Network Protection (Local VPN)"),
                    subtitle = t(
                        "חוסם אתרים ישירות במכשיר — כל אתר מותר נפתח עם תעודת האבטחה המקורית שלו. לחץ «אישור» בחלון שייפתח.",
                        "Blocks sites on-device — every allowed site keeps its real security certificate. Tap OK on the prompt.",
                    ),
                    ctaLabel = t("הפעל והמשך ←", "Enable & Continue →"),
                    badgeDoneLabel = t("פעיל ✓", "Active ✓"),
                    badgePendingLabel = t("הפעל", "Enable"),
                    onAction = onActivateVpn,
                )
                ProtectionChecklist.Step.ACCESSIBILITY -> WizardStep(
                    index = index,
                    done = done,
                    title = t("חסימת אפליקציות ודפדפן (נגישות)", "App & Browser Blocking (Accessibility)"),
                    subtitle = t(
                        "הפעל את «שומר+» ברשימת הנגישות כדי לחסום YouTube, TikTok, Play Store ואתרים חסומים בדפדפן — מיד.",
                        "Enable Shomer+ in Accessibility to instantly block YouTube, TikTok, Play Store & blocked sites in the browser.",
                    ),
                    ctaLabel = t("הפעל חסימה ←", "Enable Blocking →"),
                    badgeDoneLabel = t("פעיל ✓", "Active ✓"),
                    badgePendingLabel = t("הפעל", "Enable"),
                    onAction = onEnableAppGuard,
                )
                ProtectionChecklist.Step.OVERLAY -> WizardStep(
                    index = index,
                    done = done,
                    title = t("מסך מגן מיידי (0ms)", "Instant Shield Overlay (0ms)"),
                    subtitle = t(
                        "מאפשר להציג מסך חסימה לפני שאפליקציה או אתר חסום מספיקים להופיע.",
                        "Shows the block screen before a blocked app or site can render.",
                    ),
                    ctaLabel = t("אשר והמשך ←", "Allow & Continue →"),
                    badgeDoneLabel = t("מאושר ✓", "Allowed ✓"),
                    badgePendingLabel = t("אשר", "Allow"),
                    onAction = onGrantOverlay,
                )
                ProtectionChecklist.Step.DEVICE_ADMIN -> WizardStep(
                    index = index,
                    done = done,
                    title = t("הגנה נגד הסרה (Device Admin)", "Uninstall Protection (Device Admin)"),
                    subtitle = t(
                        "מונע הסרה לא מורשית של שומר+ — בדיוק כמו Gamban. ללא הרשאת מחיקת נתונים.",
                        "Prevents unauthorized removal of Shomer+ — just like Gamban. No data-wipe permission.",
                    ),
                    ctaLabel = t("הפעל הגנה ←", "Activate Protection →"),
                    badgeDoneLabel = t("פעיל ✓", "Active ✓"),
                    badgePendingLabel = t("הפעל", "Activate"),
                    onAction = onActivateDeviceAdmin,
                )
                ProtectionChecklist.Step.BATTERY -> WizardStep(
                    index = index,
                    done = done,
                    title = t("אישור עבודה רציפה ברקע", "Allow Background Survival"),
                    subtitle = t(
                        "מונע ממכשירי Xiaomi / Poco / Samsung לכבות את ההגנה כשהמסך נכבה.",
                        "Prevents Xiaomi / Poco / Samsung from pausing protection when the screen turns off.",
                    ),
                    ctaLabel = t("אשר והמשך ←", "Allow & Continue →"),
                    badgeDoneLabel = t("מאושר ✓", "Allowed ✓"),
                    badgePendingLabel = t("אשר", "Allow"),
                    onAction = onRequestBattery,
                )
                ProtectionChecklist.Step.PRIVATE_DNS -> WizardStep(
                    index = index,
                    done = done,
                    title = t("כיבוי Private DNS חיצוני", "Set Private DNS to Off"),
                    subtitle = t(
                        "מוודא שהטלפון לא עוקף את חוקי שומר+ דרך DNS פרטי חיצוני.",
                        "Ensures Android does not bypass Shomer+ rules via external Private DNS.",
                    ),
                    ctaLabel = t("פתח הגדרות והשלם ←", "Fix & Finish →"),
                    badgeDoneLabel = t("תקין ✓", "Clean ✓"),
                    badgePendingLabel = t("הגדרות", "Fix"),
                    onAction = onOpenPrivateDns,
                )
            }
        }
        val total = steps.size

        val nextStep = steps.firstOrNull { !it.done } ?: return View(context).apply { visibility = View.GONE }

        val card = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = dir
            background = ShomerTheme.roundedRect(
                context,
                fillColor = p.card,
                strokeColor = p.border,
                strokeWidthDp = 1,
                radiusDp = 20,
            )
            val pad = ShomerTheme.dp(context, 18)
            setPadding(pad, pad, pad, pad)
        }

        // Top Progress Row
        val topRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = dir
        }
        topRow.addView(
            TextView(context).apply {
                text = t("השלמת הגנה מהירה", "Guided Setup")
                textSize = 13f
                textDirection = txtDir
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.brand)
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            },
        )
        topRow.addView(
            TextView(context).apply {
                text = t("שלב ${nextStep.index} מתוך $total", "Step ${nextStep.index} of $total")
                textSize = 12f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textMuted)
            },
        )
        card.addView(topRow, ShomerTheme.lpBottom(context, 10))

        // Segmented progress bar (one segment per required step)
        val barRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutDirection = dir
        }
        steps.forEachIndexed { idx, s ->
            val seg = View(context).apply {
                background = ShomerTheme.roundedRect(
                    context,
                    fillColor = when {
                        s.done -> p.brand
                        s.index == nextStep.index -> p.textPrimary
                        else -> p.border
                    },
                    strokeColor = 0,
                    strokeWidthDp = 0,
                    radiusDp = 4,
                )
                layoutParams = LinearLayout.LayoutParams(0, ShomerTheme.dp(context, 5), 1f).apply {
                    if (idx < steps.lastIndex) marginEnd = ShomerTheme.dp(context, 5)
                }
            }
            barRow.addView(seg)
        }
        card.addView(barRow, ShomerTheme.lpBottom(context, 16))

        if (!showAllSteps) {
            // Single-Focus Auto-Advancing Wizard View
            card.addView(
                TextView(context).apply {
                    text = "${nextStep.index}. ${nextStep.title}"
                    textSize = 17f
                    textDirection = txtDir
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(p.textPrimary)
                },
                ShomerTheme.lpBottom(context, 6),
            )
            card.addView(
                TextView(context).apply {
                    text = nextStep.subtitle
                    textSize = 13.5f
                    textDirection = txtDir
                    setTextColor(p.textMuted)
                },
                ShomerTheme.lpBottom(context, 16),
            )
            card.addView(
                ShomerTheme.makePrimaryButton(context, nextStep.ctaLabel, p) { nextStep.onAction() },
                ShomerTheme.lpBottom(context, 10),
            )
        } else {
            // Expanded all-steps checklist view
            steps.forEachIndexed { idx, s ->
                card.addView(
                    stepRow(
                        context = context,
                        p = p,
                        dir = dir,
                        txtDir = txtDir,
                        done = s.done,
                        title = "${s.index}. ${s.title}",
                        subtitle = s.subtitle,
                        actionLabel = if (s.done) s.badgeDoneLabel else s.badgePendingLabel,
                        onAction = s.onAction,
                    ),
                    ShomerTheme.lpBottom(context, if (idx < steps.lastIndex) 10 else 12),
                )
                if (idx < steps.lastIndex) {
                    card.addView(ShomerTheme.divider(context, p, bottomMarginDp = 10))
                }
            }
        }

        // Toggle link between single-step wizard and full step list
        card.addView(
            TextView(context).apply {
                text = if (showAllSteps) {
                    t("חזור למצב אשף מודרך", "Back to Guided Wizard")
                } else {
                    t("הצג את כל $total השלבים (${state.completedCount}/$total הושלמו)", "View all $total steps (${state.completedCount}/$total done)")
                }
                textSize = 12.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textMuted)
                gravity = Gravity.CENTER
                setPadding(0, ShomerTheme.dp(context, 4), 0, ShomerTheme.dp(context, 2))
                setOnClickListener { onToggleShowAll() }
            },
        )

        return card
    }

    private fun stepRow(
        context: Context,
        p: ShomerTheme.Palette,
        dir: Int,
        txtDir: Int,
        done: Boolean,
        title: String,
        subtitle: String,
        actionLabel: String,
        onAction: () -> Unit,
    ): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = dir
        }

        val textCol = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = dir
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = ShomerTheme.dp(context, 10)
            }
        }
        textCol.addView(
            TextView(context).apply {
                text = title
                textSize = 13.5f
                textDirection = txtDir
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textPrimary)
            },
        )
        textCol.addView(
            TextView(context).apply {
                text = subtitle
                textSize = 11.5f
                textDirection = txtDir
                setTextColor(p.textMuted)
            },
        )
        row.addView(textCol)

        val actionBtn = TextView(context).apply {
            text = actionLabel
            textSize = 12f
            setTypeface(typeface, Typeface.BOLD)
            gravity = Gravity.CENTER
            setPadding(
                ShomerTheme.dp(context, 12),
                ShomerTheme.dp(context, 7),
                ShomerTheme.dp(context, 12),
                ShomerTheme.dp(context, 7),
            )
            if (done) {
                setTextColor(p.brand)
                background = ShomerTheme.roundedRect(
                    context,
                    fillColor = p.brandSoft,
                    strokeColor = p.brand,
                    radiusDp = 10,
                )
            } else {
                setTextColor(p.primaryBtnText)
                background = ShomerTheme.roundedRect(
                    context,
                    fillColor = p.primaryBtnBg,
                    strokeColor = p.primaryBtnBg,
                    radiusDp = 10,
                )
                setOnClickListener { onAction() }
            }
        }
        row.addView(actionBtn)
        return row
    }
}
