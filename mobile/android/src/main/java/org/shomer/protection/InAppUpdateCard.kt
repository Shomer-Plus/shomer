package org.shomer.protection

import android.content.Context
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import org.shomer.android.AppUpdateEvaluator

/**
 * In-App Progressive & Mandatory Update Banner Card (ADR-0019).
 * Renders a sleek 1-tap update prompt when a newer version is available, or a
 * prominent non-dismissible security update card when mandatory.
 */
object InAppUpdateCard {

    fun build(
        context: Context,
        p: ShomerTheme.Palette,
        isHe: Boolean,
        decision: AppUpdateEvaluator.Decision,
        isDownloading: Boolean,
        downloadProgressText: String?,
        onUpdateNow: () -> Unit,
    ): View {
        fun t(he: String, en: String) = if (isHe) he else en
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val txtDir = if (isHe) View.TEXT_DIRECTION_RTL else View.TEXT_DIRECTION_LTR
        val isMandatory = decision.status == AppUpdateEvaluator.Status.MANDATORY_UPDATE

        val card = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = dir
            background = ShomerTheme.roundedRect(
                context,
                fillColor = if (isMandatory) p.dangerBg else p.brandSoft,
                strokeColor = if (isMandatory) p.dangerBorder else p.brand,
                strokeWidthDp = if (isMandatory) 2 else 1,
                radiusDp = 16,
            )
            val pad = ShomerTheme.dp(context, 16)
            setPadding(pad, pad, pad, pad)
        }

        val header = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = dir
        }
        header.addView(
            TextView(context).apply {
                text = if (isMandatory) {
                    t("נדרש עדכון חובה — v${decision.latestVersionName}", "Required Security Update — v${decision.latestVersionName}")
                } else {
                    t("גרסה חדשה זמינה — v${decision.latestVersionName}", "Update Available — v${decision.latestVersionName}")
                }
                textSize = 15f
                textDirection = txtDir
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(if (isMandatory) p.dangerText else p.brand)
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            },
        )
        header.addView(
            ShomerTheme.makeBadge(
                context,
                if (isMandatory) t("חובה", "Required") else t("חדש", "New"),
                bgColor = if (isMandatory) p.dangerBorder else p.brand,
                textColor = p.primaryBtnText,
            ),
        )
        card.addView(header, ShomerTheme.lpBottom(context, 6))

        val notes = if (isHe) decision.releaseNotesHe else decision.releaseNotesEn
        if (notes.isNotBlank()) {
            card.addView(
                TextView(context).apply {
                    text = notes
                    textSize = 12.5f
                    textDirection = txtDir
                    setTextColor(p.textPrimary)
                },
                ShomerTheme.lpBottom(context, 12),
            )
        }

        val btnLabel = when {
            isDownloading -> downloadProgressText ?: t("מוריד עדכון...", "Downloading update...")
            isMandatory -> t("הורד ועדכן עכשיו (ללא איבוד הגדרות)", "Download & Update Now")
            else -> t("עדכן עכשיו בלחיצה", "Update Now")
        }

        val btn = ShomerTheme.makePrimaryButton(context, btnLabel, p) {
            if (!isDownloading) onUpdateNow()
        }.apply {
            isEnabled = !isDownloading
            alpha = if (isDownloading) 0.7f else 1.0f
        }
        card.addView(btn)

        return card
    }
}
