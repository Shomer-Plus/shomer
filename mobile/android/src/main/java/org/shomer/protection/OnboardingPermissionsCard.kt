package org.shomer.protection

import android.content.Context
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Guided 3-Step Permissions Checklist Card (ADR-0017).
 * Shows live status of:
 *   1. Local DNS VPN Filter
 *   2. Unrestricted Background Battery (Xiaomi / Poco / Samsung survival)
 *   3. Private DNS Off (no conflicting external DoT bypass)
 * Automatically collapses into a compact green status pill when all 3 steps are complete.
 */
object OnboardingPermissionsCard {

    data class State(
        val vpnActive: Boolean,
        val batteryUnrestricted: Boolean,
        val privateDnsClean: Boolean,
        val caInstalled: Boolean = true,
        val appGuardActive: Boolean = true,
    ) {
        val completedCount: Int
            get() = listOf(vpnActive, batteryUnrestricted, privateDnsClean, caInstalled, appGuardActive).count { it }
        val allDone: Boolean
            get() = completedCount == 5
    }

    fun build(
        context: Context,
        p: ShomerTheme.Palette,
        isHe: Boolean,
        state: State,
        onActivateVpn: () -> Unit,
        onRequestBattery: () -> Unit,
        onOpenPrivateDns: () -> Unit,
        onInstallCa: () -> Unit = {},
        onEnableAppGuard: () -> Unit = {},
    ): View {
        fun t(he: String, en: String) = if (isHe) he else en
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val txtDir = if (isHe) View.TEXT_DIRECTION_RTL else View.TEXT_DIRECTION_LTR

        if (state.allDone) {
            return LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                layoutDirection = dir
                background = ShomerTheme.roundedRect(
                    context,
                    fillColor = p.brandSoft,
                    strokeColor = p.brand,
                    radiusDp = 14,
                )
                setPadding(
                    ShomerTheme.dp(context, 14),
                    ShomerTheme.dp(context, 11),
                    ShomerTheme.dp(context, 14),
                    ShomerTheme.dp(context, 11),
                )
                addView(
                    TextView(context).apply {
                        text = t("✓ כל 5 הרשאות ההגנה מוגדרות ופעילות", "✓ All 5 Protection Permissions Active")
                        textSize = 13f
                        textDirection = txtDir
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(p.brand)
                    },
                )
            }
        }

        val card = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = dir
            setPadding(ShomerTheme.dp(context, 4), ShomerTheme.dp(context, 8), ShomerTheme.dp(context, 4), ShomerTheme.dp(context, 8))
        }

        val headerRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = dir
        }
        headerRow.addView(
            TextView(context).apply {
                text = t("אשף הרשאות מהיר", "Quick Setup Checklist")
                textSize = 15.5f
                textDirection = txtDir
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textPrimary)
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            },
        )
        headerRow.addView(
            ShomerTheme.makeBadge(
                context,
                "${state.completedCount}/5",
                bgColor = p.warnBg,
                textColor = p.warnText,
                borderColor = p.warnBorder,
            ),
        )
        card.addView(headerRow, ShomerTheme.lpBottom(context, 12))

        card.addView(
            stepRow(
                context = context,
                p = p,
                dir = dir,
                txtDir = txtDir,
                done = state.vpnActive,
                title = t("1. הפעלת סינון VPN מקומי", "1. Enable Local DNS VPN"),
                subtitle = t(
                    "חוסם אתרים ואפליקציות ישירות במכשיר ללא שרתים חיצוניים.",
                    "Blocks sites and apps directly on-device with zero external proxy.",
                ),
                actionLabel = if (state.vpnActive) t("פעיל ✓", "Active ✓") else t("הפעל", "Enable"),
                onAction = onActivateVpn,
            ),
            ShomerTheme.lpBottom(context, 10),
        )

        card.addView(ShomerTheme.divider(context, p, bottomMarginDp = 10))

        card.addView(
            stepRow(
                context = context,
                p = p,
                dir = dir,
                txtDir = txtDir,
                done = state.batteryUnrestricted,
                title = t("2. עבודה רציפה ברקע (סוללה)", "2. Unrestricted Background Battery"),
                subtitle = t(
                    "מונע מ-Xiaomi / Poco / Samsung לכבות את ההגנה כשהמסך נכבה.",
                    "Prevents Xiaomi / Poco / Samsung from pausing protection in the background.",
                ),
                actionLabel = if (state.batteryUnrestricted) t("מאושר ✓", "Allowed ✓") else t("אשר", "Allow"),
                onAction = onRequestBattery,
            ),
            ShomerTheme.lpBottom(context, 10),
        )

        card.addView(ShomerTheme.divider(context, p, bottomMarginDp = 10))

        card.addView(
            stepRow(
                context = context,
                p = p,
                dir = dir,
                txtDir = txtDir,
                done = state.privateDnsClean,
                title = t("3. כיבוי Private DNS חיצוני", "3. Set Private DNS to Off"),
                subtitle = t(
                    "מוודא שהטלפון לא עוקף את חוקי שומר+ דרך DNS פרטי אחר.",
                    "Ensures Android does not bypass Shomer+ rules via external DoT.",
                ),
                actionLabel = if (state.privateDnsClean) t("תקין ✓", "Clean ✓") else t("הגדרות", "Fix"),
                onAction = onOpenPrivateDns,
            ),
            ShomerTheme.lpBottom(context, 10),
        )

        card.addView(ShomerTheme.divider(context, p, bottomMarginDp = 10))

        card.addView(
            stepRow(
                context = context,
                p = p,
                dir = dir,
                txtDir = txtDir,
                done = state.caInstalled,
                title = t("4. רישיון הגנה ל-Chrome (ללא הבהוב)", "4. Chrome Protection License (Zero-Flash)"),
                subtitle = t(
                    "מאפשר מחיקת תמונות, AI וממומנים מהדף עוד לפני שהוא נטען — אישור חד-פעמי כמו ברימון.",
                    "Strips images, AI Mode & ads BEFORE Chrome renders 1 pixel — one-time install.",
                ),
                actionLabel = if (state.caInstalled) t("מותקן ✓", "Installed ✓") else t("התקן", "Install"),
                onAction = onInstallCa,
            ),
            ShomerTheme.lpBottom(context, 10),
        )

        card.addView(ShomerTheme.divider(context, p, bottomMarginDp = 10))

        card.addView(
            stepRow(
                context = context,
                p = p,
                dir = dir,
                txtDir = txtDir,
                done = state.appGuardActive,
                title = t("5. חסימת אפליקציות וחנויות (נגישות)", "5. Universal App & Store Blocker"),
                subtitle = t(
                    "חוסם פתיחה של Play Store, GetApps, Galaxy Store, YouTube ו-TikTok בכל מכשיר אנדרואיד.",
                    "Blocks Play Store, GetApps, Galaxy Store, YouTube & TikTok from opening on any Android device.",
                ),
                actionLabel = if (state.appGuardActive) t("פעיל ✓", "Active ✓") else t("הפעל", "Enable"),
                onAction = onEnableAppGuard,
            ),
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
                setTextColor(if (done) p.brand else p.textPrimary)
            },
        )
        textCol.addView(
            TextView(context).apply {
                text = subtitle
                textSize = 11.5f
                textDirection = txtDir
                setTextColor(p.textMuted)
                setPadding(0, ShomerTheme.dp(context, 2), 0, 0)
            },
        )
        row.addView(textCol)

        val actionBtn = TextView(context).apply {
            text = actionLabel
            textSize = 12f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(if (done) p.brand else p.primaryBtnText)
            gravity = Gravity.CENTER
            background = ShomerTheme.roundedRect(
                context,
                fillColor = if (done) p.brandSoft else p.primaryBtnBg,
                strokeColor = if (done) p.brand else null,
                radiusDp = 10,
            )
            setPadding(
                ShomerTheme.dp(context, 12),
                ShomerTheme.dp(context, 7),
                ShomerTheme.dp(context, 12),
                ShomerTheme.dp(context, 7),
            )
            isEnabled = !done
            if (!done) {
                setOnClickListener { onAction() }
            }
        }
        row.addView(actionBtn)
        return row
    }
}
