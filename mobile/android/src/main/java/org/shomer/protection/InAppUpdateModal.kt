package org.shomer.protection

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import org.shomer.android.AppUpdateEvaluator

/**
 * Clean, Centered Update Modal Dialog (ADR-0019).
 * Non-ugly, Apple/Banking-style modal with zero technical version numbers.
 * When mandatory, cannot be dismissed until updated.
 */
class InAppUpdateModal(
    private val activity: Activity,
    private val isHe: Boolean,
    private val decision: AppUpdateEvaluator.Decision,
    private val onUpdateNow: () -> Unit,
    private val onDismissLater: () -> Unit,
) {
    private var dialog: AlertDialog? = null
    private var primaryBtn: Button? = null

    fun show() {
        val p = ShomerTheme.palette(activity)
        fun t(he: String, en: String) = if (isHe) he else en
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val isMandatory = decision.status == AppUpdateEvaluator.Status.MANDATORY_UPDATE

        val container = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutDirection = dir
            background = ShomerTheme.roundedRect(
                activity,
                fillColor = p.card,
                strokeColor = p.border,
                strokeWidthDp = 1,
                radiusDp = 24,
            )
            val hPad = ShomerTheme.dp(activity, 24)
            val vPad = ShomerTheme.dp(activity, 28)
            setPadding(hPad, vPad, hPad, vPad)
        }

        // Calm circular icon emblem
        val emblemBg = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(p.brandSoft)
            setStroke(ShomerTheme.dp(activity, 1), p.brand)
        }
        container.addView(
            TextView(activity).apply {
                text = "↑"
                textSize = 26f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.brand)
                gravity = Gravity.CENTER
                background = emblemBg
                layoutParams = LinearLayout.LayoutParams(
                    ShomerTheme.dp(activity, 56),
                    ShomerTheme.dp(activity, 56),
                ).apply {
                    bottomMargin = ShomerTheme.dp(activity, 18)
                }
            },
        )

        // Clean human headline (zero version numbers)
        container.addView(
            TextView(activity).apply {
                text = if (isMandatory) {
                    t("נדרש עדכון לאפליקציה", "Update Required")
                } else {
                    t("עדכון חדש זמין", "Update Available")
                }
                textSize = 21f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textPrimary)
                gravity = Gravity.CENTER
            },
            ShomerTheme.lpBottom(activity, 8),
        )

        // Calm reassuring description
        container.addView(
            TextView(activity).apply {
                text = t(
                    "שיפרנו את ההגנה, היציבות והמהירות במכשיר שלך. לחץ לעדכון מהיר — כל ההגדרות שלך נשמרות.",
                    "We improved protection, stability, and speed on your device. Tap to update — all your settings are preserved.",
                )
                textSize = 14f
                setTextColor(p.textMuted)
                gravity = Gravity.CENTER
            },
            ShomerTheme.lpBottom(activity, 24),
        )

        val btn = ShomerTheme.makePrimaryButton(
            activity,
            t("עדכן עכשיו", "Update Now"),
            p,
        ) {
            onUpdateNow()
        }
        primaryBtn = btn
        container.addView(btn, ShomerTheme.lpBottom(activity, if (isMandatory) 0 else 10))

        if (!isMandatory) {
            container.addView(
                TextView(activity).apply {
                    text = t("מאוחר יותר", "Later")
                    textSize = 13.5f
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(p.textDim)
                    gravity = Gravity.CENTER
                    setPadding(
                        ShomerTheme.dp(activity, 12),
                        ShomerTheme.dp(activity, 10),
                        ShomerTheme.dp(activity, 12),
                        ShomerTheme.dp(activity, 4),
                    )
                    setOnClickListener {
                        dismiss()
                        onDismissLater()
                    }
                },
            )
        }

        val dlg = AlertDialog.Builder(activity)
            .setView(container)
            .setCancelable(!isMandatory)
            .create()

        dlg.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dlg.setCanceledOnTouchOutside(!isMandatory)
        dlg.show()
        dialog = dlg
    }

    fun setDownloadingState(isDownloading: Boolean, progressText: String? = null) {
        primaryBtn?.apply {
            isEnabled = !isDownloading
            alpha = if (isDownloading) 0.7f else 1.0f
            text = if (isDownloading) {
                progressText ?: if (isHe) "מוריד עדכון..." else "Downloading update..."
            } else {
                if (isHe) "עדכן עכשיו" else "Update Now"
            }
        }
    }

    fun dismiss() {
        try {
            dialog?.dismiss()
        } catch (_: Exception) {
        }
        dialog = null
        primaryBtn = null
    }

    val isShowing: Boolean
        get() = dialog?.isShowing == true
}
