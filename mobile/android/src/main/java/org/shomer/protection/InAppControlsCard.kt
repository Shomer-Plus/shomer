package org.shomer.protection

import android.content.Context
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.widget.SwitchCompat

/**
 * In-App 2-Way Protection Controls Card (ADR-0017).
 * Mirrors the Web Dashboard's 2x2 Protection Profile selector and provides 5 quick
 * service/safety toggles synced 2-way via `PATCH /api/sync/policy`.
 * Automatically switches to a clean read-only locked state when `lockMode != "unlocked"`.
 */
object InAppControlsCard {

    data class QuickToggle(
        val id: String,
        val labelHe: String,
        val labelEn: String,
        val checked: Boolean,
    )

    fun build(
        context: Context,
        p: ShomerTheme.Palette,
        isHe: Boolean,
        prefs: ShomerPrefs,
        isBusy: Boolean,
        onSelectLevel: (String) -> Unit,
        onToggleService: (serviceId: String, nowBlocked: Boolean) -> Unit,
        onToggleSafeSearch: (enabled: Boolean) -> Unit,
        onToggleBlockImages: (enabled: Boolean) -> Unit,
    ): View {
        fun t(he: String, en: String) = if (isHe) he else en
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val txtDir = if (isHe) View.TEXT_DIRECTION_RTL else View.TEXT_DIRECTION_LTR
        val isLocked = prefs.lockMode != "unlocked"
        val controlsEnabled = !isLocked && !isBusy

        val card = ShomerTheme.makeCard(context, p, isHe)

        val header = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = dir
        }
        header.addView(
            TextView(context).apply {
                text = t("שליטה מהירה בהגנה", "Quick Protection Controls")
                textSize = 15.5f
                textDirection = txtDir
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textPrimary)
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            },
        )
        if (isLocked) {
            header.addView(
                ShomerTheme.makeBadge(
                    context,
                    t("נעול", "Locked"),
                    bgColor = p.warnBg,
                    textColor = p.warnText,
                    borderColor = p.warnBorder,
                ),
            )
        }
        card.addView(header, ShomerTheme.lpBottom(context, 6))

        card.addView(
            TextView(context).apply {
                text = if (isLocked) {
                    t(
                        "המכשיר נעול (${prefs.lockMode}). שינויים אפשריים רק מלוח הבקרה באתר.",
                        "Device is locked (${prefs.lockMode}). Changes must be made on the Web Dashboard.",
                    )
                } else {
                    t(
                        "כל שינוי כאן מסתנכרן מיד עם החשבון והאתר.",
                        "Changes here sync instantly with your Web Dashboard.",
                    )
                }
                textSize = 12f
                textDirection = txtDir
                setTextColor(p.textMuted)
            },
            ShomerTheme.lpBottom(context, 14),
        )

        // 2x2 Protection Profile Radio Grid matching Web Dashboard
        val profiles = listOf(
            Triple("kosher", t("עסקי כשר", "Kosher Business"), t("מקסימום הגנה", "Maximum")),
            Triple("strict", t("ילדים מחמיר", "Strict Kids"), t("ללא רשתות ומשחקים", "No social/games")),
            Triple("family", t("משפחה מוגנת", "Family Safe"), t("סינון משפחתי", "Family filter")),
            Triple("basic", t("בסיסי", "Basic"), t("סינון בסיסי", "Baseline")),
        )

        for (rowIdx in 0..1) {
            val row = LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutDirection = dir
            }
            for (colIdx in 0..1) {
                val (lvl, title, sub) = profiles[rowIdx * 2 + colIdx]
                val selected = prefs.policyLevel.equals(lvl, ignoreCase = true)
                val tile = LinearLayout(context).apply {
                    orientation = LinearLayout.VERTICAL
                    layoutDirection = dir
                    background = ShomerTheme.roundedRect(
                        context,
                        fillColor = if (selected) p.brandSoft else p.cardSubtle,
                        strokeColor = if (selected) p.brand else p.border,
                        strokeWidthDp = if (selected) 2 else 1,
                        radiusDp = 12,
                    )
                    val pad = ShomerTheme.dp(context, 11)
                    setPadding(pad, pad, pad, pad)
                    alpha = if (controlsEnabled || selected) 1.0f else 0.55f
                    layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                        if (colIdx == 0) marginEnd = ShomerTheme.dp(context, 8)
                    }
                    isEnabled = controlsEnabled
                    if (controlsEnabled) {
                        setOnClickListener { onSelectLevel(lvl) }
                    }
                }
                tile.addView(
                    TextView(context).apply {
                        text = title
                        textSize = 13f
                        textDirection = txtDir
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(if (selected) p.brand else p.textPrimary)
                    },
                )
                tile.addView(
                    TextView(context).apply {
                        text = sub
                        textSize = 11f
                        textDirection = txtDir
                        setTextColor(p.textMuted)
                    },
                )
                row.addView(tile)
            }
            card.addView(row, ShomerTheme.lpBottom(context, 8))
        }

        card.addView(ShomerTheme.divider(context, p), ShomerTheme.lpBottom(context, 10))

        // 5 Quick Toggles (TikTok, Instagram, YouTube, SafeSearch, Block Google Images)
        val blockedSet = prefs.blockedServices
        val toggles = listOf(
            QuickToggle("tiktok", "חסימת טיקטוק (TikTok)", "Block TikTok", blockedSet.contains("tiktok") || prefs.blockedDomains.contains("tiktok.com")),
            QuickToggle("instagram", "חסימת אינסטגרם (Instagram)", "Block Instagram", blockedSet.contains("instagram") || prefs.blockedDomains.contains("instagram.com")),
            QuickToggle("youtube", "חסימת יוטיוב (YouTube)", "Block YouTube", blockedSet.contains("youtube") || prefs.blockedDomains.contains("youtube.com")),
            QuickToggle("safesearch", "חיפוש בטוח (SafeSearch)", "Enforce SafeSearch", prefs.enforceSafeSearch),
            QuickToggle("google_images", "חסימת תמונות בגוגל", "Block Google Images", prefs.blockGoogleImages),
        )

        toggles.forEachIndexed { idx, item ->
            val row = LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                layoutDirection = dir
                setPadding(0, ShomerTheme.dp(context, 6), 0, ShomerTheme.dp(context, 6))
            }
            row.addView(
                TextView(context).apply {
                    text = t(item.labelHe, item.labelEn)
                    textSize = 13.5f
                    textDirection = txtDir
                    setTextColor(if (controlsEnabled) p.textPrimary else p.textMuted)
                    layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                },
            )
            val sw = SwitchCompat(context).apply {
                isChecked = item.checked
                isEnabled = controlsEnabled
                setOnCheckedChangeListener { _, isChecked ->
                    if (!controlsEnabled) return@setOnCheckedChangeListener
                    when (item.id) {
                        "safesearch" -> onToggleSafeSearch(isChecked)
                        "google_images" -> onToggleBlockImages(isChecked)
                        else -> onToggleService(item.id, isChecked)
                    }
                }
            }
            row.addView(sw)
            card.addView(row)
            if (idx < toggles.lastIndex) {
                card.addView(ShomerTheme.divider(context, p))
            }
        }

        return card
    }
}
