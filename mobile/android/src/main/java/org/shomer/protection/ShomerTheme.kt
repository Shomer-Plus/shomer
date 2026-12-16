package org.shomer.protection

import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Shared Shomer+ Design Tokens & Reusable View Factories (ADR-0017).
 * Mirrors the exact Web Dashboard Dark & Light palette with zero extra Gradle dependencies.
 */
object ShomerTheme {

    data class Palette(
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
        val warnBg: Int,
        val warnBorder: Int,
        val warnText: Int,
        val primaryBtnBg: Int,
        val primaryBtnText: Int,
        val secondaryBtnBg: Int,
        val secondaryBtnText: Int,
        val dangerBg: Int,
        val dangerBorder: Int,
        val dangerText: Int,
    )

    fun palette(context: Context): Palette {
        val nightMode = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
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
                warnBg = Color.parseColor("#271F0E"),
                warnBorder = Color.parseColor("#854D0E"),
                warnText = Color.parseColor("#FDE047"),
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
                warnBg = Color.parseColor("#FFFBEB"),
                warnBorder = Color.parseColor("#FCD34D"),
                warnText = Color.parseColor("#92400E"),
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

    fun dp(context: Context, value: Int): Int {
        return (value * context.resources.displayMetrics.density).toInt()
    }

    fun roundedRect(
        context: Context,
        fillColor: Int,
        strokeColor: Int? = null,
        strokeWidthDp: Int = 1,
        radiusDp: Int = 14,
    ): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(context, radiusDp).toFloat()
            setColor(fillColor)
            if (strokeColor != null) {
                setStroke(dp(context, strokeWidthDp), strokeColor)
            }
        }
    }

    fun makeCard(context: Context, p: Palette, isHe: Boolean): LinearLayout {
        return LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
            background = roundedRect(context, fillColor = p.card, strokeColor = p.border, radiusDp = 18)
            val pad = dp(context, 18)
            setPadding(pad, pad, pad, pad)
        }
    }

    fun makePrimaryButton(
        context: Context,
        label: String,
        p: Palette,
        onClick: () -> Unit,
    ): Button {
        return Button(context).apply {
            text = label
            isAllCaps = false
            textSize = 15f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.primaryBtnText)
            background = roundedRect(context, fillColor = p.primaryBtnBg, radiusDp = 14)
            setPadding(dp(context, 16), dp(context, 13), dp(context, 16), dp(context, 13))
            minimumHeight = dp(context, 48)
            setOnClickListener { onClick() }
        }
    }

    fun makeSecondaryButton(
        context: Context,
        label: String,
        p: Palette,
        onClick: () -> Unit,
    ): Button {
        return Button(context).apply {
            text = label
            isAllCaps = false
            textSize = 14f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.secondaryBtnText)
            background = roundedRect(
                context,
                fillColor = p.secondaryBtnBg,
                strokeColor = p.border,
                radiusDp = 12,
            )
            setPadding(dp(context, 14), dp(context, 11), dp(context, 14), dp(context, 11))
            minimumHeight = dp(context, 44)
            setOnClickListener { onClick() }
        }
    }

    fun makeBadge(
        context: Context,
        label: String,
        bgColor: Int,
        textColor: Int,
        borderColor: Int? = null,
    ): TextView {
        return TextView(context).apply {
            text = label
            textSize = 11.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(textColor)
            gravity = Gravity.CENTER
            background = roundedRect(
                context,
                fillColor = bgColor,
                strokeColor = borderColor,
                radiusDp = 999,
            )
            setPadding(dp(context, 10), dp(context, 4), dp(context, 10), dp(context, 4))
        }
    }

    fun divider(context: Context, p: Palette, bottomMarginDp: Int = 0): View {
        return View(context).apply {
            setBackgroundColor(p.border)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(context, 1),
            ).apply {
                if (bottomMarginDp > 0) bottomMargin = dp(context, bottomMarginDp)
            }
        }
    }

    fun lpBottom(context: Context, bottomDp: Int): LinearLayout.LayoutParams {
        return LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply {
            bottomMargin = dp(context, bottomDp)
        }
    }
}
