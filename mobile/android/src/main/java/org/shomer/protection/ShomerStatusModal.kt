package org.shomer.protection

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AlertDialog

/**
 * Sleek, Centered Shomer+ Modals matching InAppUpdateModal 1:1.
 * Zero stock Android AlertDialog chrome, zero version numbers, calm & modern.
 */
object ShomerStatusModal {

    private fun buildContainer(activity: Activity, isHe: Boolean, p: ShomerTheme.Palette): LinearLayout {
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        return LinearLayout(activity).apply {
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
    }

    private fun buildEmblem(
        activity: Activity,
        symbol: String,
        p: ShomerTheme.Palette,
        isError: Boolean = false,
    ): TextView {
        val emblemBg = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(if (isError) p.dangerBg else p.brandSoft)
            setStroke(ShomerTheme.dp(activity, 1), if (isError) p.dangerBorder else p.brand)
        }
        return TextView(activity).apply {
            text = symbol
            textSize = 24f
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
        }
    }

    private fun buildCancelLink(
        activity: Activity,
        label: String,
        p: ShomerTheme.Palette,
        onClick: () -> Unit,
    ): TextView = TextView(activity).apply {
        text = label
        textSize = 13.5f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(p.textMuted)
        gravity = Gravity.CENTER
        setPadding(
            ShomerTheme.dp(activity, 12),
            ShomerTheme.dp(activity, 14),
            ShomerTheme.dp(activity, 12),
            ShomerTheme.dp(activity, 4),
        )
        setOnClickListener { onClick() }
    }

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
        val btnText = confirmLabel ?: if (isHe) "אישור" else "OK"
        val container = buildContainer(activity, isHe, p)

        container.addView(buildEmblem(activity, if (isError) "!" else "✓", p, isError))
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

    fun showConfirm(
        activity: Activity,
        isHe: Boolean,
        symbol: String,
        title: String,
        subtitle: String,
        confirmLabel: String,
        cancelLabel: String? = null,
        isDanger: Boolean = false,
        onConfirm: () -> Unit,
    ) {
        if (activity.isFinishing) return
        val p = ShomerTheme.palette(activity)
        val container = buildContainer(activity, isHe, p)

        container.addView(buildEmblem(activity, symbol, p, isError = isDanger))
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
            ShomerTheme.makePrimaryButton(activity, confirmLabel, p) {
                dlg.dismiss()
                onConfirm()
            },
        )
        container.addView(
            buildCancelLink(activity, cancelLabel ?: if (isHe) "ביטול" else "Cancel", p) {
                dlg.dismiss()
            },
        )

        dlg.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dlg.show()
    }

    fun showInput(
        activity: Activity,
        isHe: Boolean,
        symbol: String,
        title: String,
        subtitle: String,
        hint: String,
        confirmLabel: String,
        cancelLabel: String? = null,
        initialText: String = "",
        onSubmit: (String) -> Unit,
    ) {
        if (activity.isFinishing || activity.isDestroyed) return
        val p = ShomerTheme.palette(activity)
        val txtDir = if (isHe) View.TEXT_DIRECTION_RTL else View.TEXT_DIRECTION_LTR
        val container = buildContainer(activity, isHe, p)

        container.addView(buildEmblem(activity, symbol, p, isError = false))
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
            ShomerTheme.lpBottom(activity, 18),
        )

        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val input = EditText(activity).apply {
            this.hint = hint
            if (initialText.isNotBlank()) {
                setText(initialText)
                setSelection(initialText.length)
            }
            textSize = 14.5f
            setTextColor(p.textPrimary)
            setHintTextColor(p.textDim)
            layoutDirection = dir
            textDirection = txtDir
            textAlignment = View.TEXT_ALIGNMENT_VIEW_START
            gravity = Gravity.START or Gravity.TOP
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            minLines = 2
            maxLines = 4
            val hPad = ShomerTheme.dp(activity, 14)
            val vPad = ShomerTheme.dp(activity, 12)
            setPadding(hPad, vPad, hPad, vPad)
            background = ShomerTheme.roundedRect(
                activity,
                fillColor = p.inputBg,
                strokeColor = p.borderStrong,
                strokeWidthDp = 1,
                radiusDp = 14,
            )
        }
        container.addView(input, ShomerTheme.lpBottom(activity, 20))

        val dlg = AlertDialog.Builder(activity)
            .setView(container)
            .setCancelable(true)
            .create()

        container.addView(
            ShomerTheme.makePrimaryButton(activity, confirmLabel, p) {
                val text = input.text.toString().trim()
                dlg.dismiss()
                onSubmit(text)
            },
        )
        container.addView(
            buildCancelLink(activity, cancelLabel ?: if (isHe) "ביטול" else "Cancel", p) {
                dlg.dismiss()
            },
        )

        dlg.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dlg.show()
    }
}
