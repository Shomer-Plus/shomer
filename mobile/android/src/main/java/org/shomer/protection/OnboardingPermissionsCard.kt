package org.shomer.protection

import android.content.Context
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Guided Auto-Advancing Setup Wizard (v0.0.0.5):
 * Shows ONE clear step at a time with a progress bar and automatically advances onResume()
 * the instant each permission is granted, with an optional toggle to view all 5 steps.
 */
object OnboardingPermissionsCard {

    data class State(
        val vpnActive: Boolean,
        val batteryUnrestricted: Boolean,
        val privateDnsClean: Boolean,
        val appGuardActive: Boolean = true,
        val caInstalled: Boolean = true,
    ) {
        val completedCount: Int
            get() = listOf(vpnActive, batteryUnrestricted, privateDnsClean, appGuardActive, caInstalled).count { it }
        val allDone: Boolean
            get() = completedCount == 5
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
        onInstallCa: () -> Unit = {},
    ): View {
        fun t(he: String, en: String) = if (isHe) he else en
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val txtDir = if (isHe) View.TEXT_DIRECTION_RTL else View.TEXT_DIRECTION_LTR

        if (state.allDone) {
            return View(context).apply { visibility = View.GONE }
        }

        val steps = listOf(
            WizardStep(
                index = 1,
                done = state.vpnActive,
                title = t("הפעלת סינון VPN מקומי", "Enable Local DNS VPN"),
                subtitle = t(
                    "חוסם אתרים ואפליקציות ישירות במכשיר ללא שרתים חיצוניים. לחץ «אישור» בחלון שייפתח.",
                    "Blocks sites and apps directly on-device with zero external proxy. Tap OK on the prompt.",
                ),
                ctaLabel = t("הפעל והמשך ←", "Enable & Continue →"),
                badgeDoneLabel = t("פעיל ✓", "Active ✓"),
                badgePendingLabel = t("הפעל", "Enable"),
                onAction = onActivateVpn,
            ),
            WizardStep(
                index = 2,
                done = state.batteryUnrestricted,
                title = t("אישור עבודה רציפה ברקע", "Allow Background Survival"),
                subtitle = t(
                    "מונע ממכשירי Xiaomi / Poco / Samsung לכבות את ההגנה כשהמסך נכבה.",
                    "Prevents Xiaomi / Poco / Samsung from pausing protection when the screen turns off.",
                ),
                ctaLabel = t("אשר והמשך ←", "Allow & Continue →"),
                badgeDoneLabel = t("מאושר ✓", "Allowed ✓"),
                badgePendingLabel = t("אשר", "Allow"),
                onAction = onRequestBattery,
            ),
            WizardStep(
                index = 3,
                done = state.privateDnsClean,
                title = t("כיבוי Private DNS חיצוני", "Set Private DNS to Off"),
                subtitle = t(
                    "מוודא שהטלפון לא עוקף את חוקי שומר+ דרך DNS פרטי חיצוני.",
                    "Ensures Android does not bypass Shomer+ rules via external Private DNS.",
                ),
                ctaLabel = t("פתח הגדרות והמשך ←", "Fix & Continue →"),
                badgeDoneLabel = t("תקין ✓", "Clean ✓"),
                badgePendingLabel = t("הגדרות", "Fix"),
                onAction = onOpenPrivateDns,
            ),
            WizardStep(
                index = 4,
                done = state.appGuardActive,
                title = t("חסימת אפליקציות וחנויות (נגישות)", "Universal App & Store Blocker"),
                subtitle = t(
                    "הפעל את «שומר+» ברשימת הנגישות כדי לחסום פתיחה של Play Store, GetApps, YouTube ו-TikTok בכל מכשיר אנדרואיד.",
                    "Enable Shomer+ in Accessibility to block Play Store, GetApps, YouTube & TikTok from opening.",
                ),
                ctaLabel = t("הפעל חסימת אפליקציות ←", "Enable App Blocker →"),
                badgeDoneLabel = t("פעיל ✓", "Active ✓"),
                badgePendingLabel = t("הפעל", "Enable"),
                onAction = onEnableAppGuard,
            ),
            WizardStep(
                index = 5,
                done = state.caInstalled,
                title = t("רישיון הגנה ל-Chrome (ללא הבהוב)", "Chrome Protection License"),
                subtitle = t(
                    "מאפשר מחיקת תמונות גוגל, AI וממומנים מהדף עוד לפני שהוא נטען — אישור חד-פעמי.",
                    "Strips Google Images, AI Mode & ads BEFORE Chrome renders 1 pixel — one-time install.",
                ),
                ctaLabel = t("התקן רישיון והשלם ←", "Install License & Finish →"),
                badgeDoneLabel = t("מותקן ✓", "Installed ✓"),
                badgePendingLabel = t("התקן", "Install"),
                onAction = onInstallCa,
            ),
        )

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
                text = t("שלב ${nextStep.index} מתוך 5", "Step ${nextStep.index} of 5")
                textSize = 12f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textMuted)
            },
        )
        card.addView(topRow, ShomerTheme.lpBottom(context, 10))

        // Segmented 5-step Progress Bar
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
            // Expanded All-5-Steps Checklist View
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

        // Toggle link between single-step wizard and full 5-step list
        card.addView(
            TextView(context).apply {
                text = if (showAllSteps) {
                    t("חזור למצב אשף מודרך", "Back to Guided Wizard")
                } else {
                    t("הצג את כל 5 השלבים (${state.completedCount}/5 הושלמו)", "View all 5 steps (${state.completedCount}/5 done)")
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
