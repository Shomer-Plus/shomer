package org.shomer.protection

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AlertDialog

/**
 * Sleek, Centered Confirmation / Status Modal matching InAppUpdateModal.
 * Zero version numbers, calm visual feedback for sync & actions.
 */
object ShomerStatusModal {

    fun show(
        activity: Activity,
        isHe: Boolean,
        title: String,
        subtitle: String,
        isError: Boolean = false,
        confirmLabel: String? = null,
        onConfirm: (() -> Unit)? = null,
    ) {
        if (activity.isFinishing) return
        val p = ShomerTheme.palette(activity)
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val btnText = confirmLabel ?: if (isHe) "אישור" else "OK"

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

        val emblemBg = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(if (isError) p.dangerBg else p.brandSoft)
            setStroke(ShomerTheme.dp(activity, 1), if (isError) p.dangerBorder else p.brand)
        }
        container.addView(
            TextView(activity).apply {
                text = if (isError) "!" else "✓"
                textSize = 26f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(if (isError) p.dangerText else p.brand)
                gravity = Gravity.CENTER
                background = emblemBg
                layoutParams = LinearLayout.LayoutParams(
                    ShomerTheme.dp(activity, 56),
                    ShomerTheme.dp(activity, 56),
                ).apply {
                    bottomMargin = ShomerTheme.dp(activity, 16)
                }
            },
        )

        container.addView(
            TextView(activity).apply {
                text = title
                textSize = 20f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(p.textPrimary)
                gravity = Gravity.CENTER
            },
            ShomerTheme.lpBottom(activity, 8),
        )

        container.addView(
            TextView(activity).apply {
                text = subtitle
                textSize = 14f
                setTextColor(p.textMuted)
                gravity = Gravity.CENTER
            },
            ShomerTheme.lpBottom(activity, 22),
        )

        val dlg = AlertDialog.Builder(activity)
            .setView(container)
            .setCancelable(true)
            .create()

        container.addView(
            ShomerTheme.makePrimaryButton(activity, btnText, p) {
                dlg.dismiss()
                onConfirm?.invoke()
            },
        )

        dlg.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dlg.show()
    }
}
