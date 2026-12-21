package org.shomer.protection

import android.content.Context
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import org.shomer.android.AppGuardMatcher

/**
 * Swiss Monochrome Enterprise Block Screen — strictly bound to Shomer+'s system theme tokens
 * (`MainActivity.Palette`: `#070A0D` / `#0E1318` / `#1E2936` dark, `#F8FAFC` / `#FFFFFF` / `#E2E8F0` light,
 * single surgical `#10B981` / `#059669` active status dot, zero neon circles or stacked badges).
 *
 * Shared by both `ChannelGuardService` (`TYPE_ACCESSIBILITY_OVERLAY`) and `BlockedAppActivity`.
 */
object ShomerBlockScreenView {

    fun build(
        context: Context,
        isHe: Boolean,
        blockedPackage: String?,
        policyLevel: String,
        interactive: Boolean,
        onReturnHome: () -> Unit = {},
        onRequestUnlock: () -> Unit = {},
    ): View {
        val nightMode = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        val isDark = nightMode == Configuration.UI_MODE_NIGHT_YES

        // Exact Shomer+ System Theme tokens (1-to-1 parity with MainActivity.Palette)
        val bg = if (isDark) Color.parseColor("#070A0D") else Color.parseColor("#F8FAFC")
        val surface = if (isDark) Color.parseColor("#0E1318") else Color.parseColor("#FFFFFF")
        val border = if (isDark) Color.parseColor("#1E2936") else Color.parseColor("#E2E8F0")
        val divider = if (isDark) Color.parseColor("#18212C") else Color.parseColor("#E2E8F0")
        val textPrimary = if (isDark) Color.parseColor("#F8FAFC") else Color.parseColor("#0F172A")
        val textMuted = if (isDark) Color.parseColor("#94A3B8") else Color.parseColor("#475569")
        val textDim = if (isDark) Color.parseColor("#64748B") else Color.parseColor("#64748B")
        val brand = if (isDark) Color.parseColor("#10B981") else Color.parseColor("#059669")
        val primaryBtnBg = if (isDark) Color.parseColor("#F8FAFC") else Color.parseColor("#0F172A")
        val primaryBtnText = if (isDark) Color.parseColor("#070A0D") else Color.parseColor("#FFFFFF")
        val secondaryBtnBg = if (isDark) Color.parseColor("#141B23") else Color.parseColor("#FFFFFF")
        val secondaryBtnBorder = if (isDark) Color.parseColor("#2B3A4B") else Color.parseColor("#CBD5E1")
        val secondaryBtnText = if (isDark) Color.parseColor("#E2E8F0") else Color.parseColor("#0F172A")

        val density = context.resources.displayMetrics.density
        val dp = { v: Int -> (v * density).toInt() }
        val startGravity = if (isHe) Gravity.RIGHT else Gravity.LEFT

        val root = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
            setBackgroundColor(bg)
            setPadding(dp(26), dp(42), dp(26), dp(34))
        }

        // Compact 260ms browser-back shield mode
        if (!interactive) {
            root.gravity = Gravity.CENTER
            root.addView(
                LockIconBoxView(context, surface, border, textPrimary).apply {
                    layoutParams = LinearLayout.LayoutParams(dp(48), dp(48)).apply {
                        bottomMargin = dp(16)
                    }
                },
            )
            root.addView(
                TextView(context).apply {
                    text = if (isHe) "\u200ESHOMER+\u200E · הגישה נחסמה" else "SHOMER+ · Access Blocked"
                    textSize = 16.5f
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(textPrimary)
                    gravity = Gravity.CENTER
                },
            )
            return root
        }

        val appName = if (!blockedPackage.isNullOrBlank()) {
            AppGuardMatcher.friendlyAppName(blockedPackage, isHe)
        } else {
            if (isHe) "אפליקציה זו" else "This App"
        }
        val levelLabel = AppGuardMatcher.friendlyPolicyLevelName(policyLevel, isHe)

        // 1. Top architectural bar: SHOMER+ wordmark + subtle status dot
        val topBar = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, 0, 0, dp(16))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
        }
        topBar.addView(
            TextView(context).apply {
                text = "\u200ESHOMER+\u200E"
                textSize = 13f
                setTypeface(typeface, Typeface.BOLD)
                letterSpacing = 0.14f
                setTextColor(textPrimary)
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            },
        )
        val statusRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        statusRow.addView(
            View(context).apply {
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(brand)
                }
                layoutParams = LinearLayout.LayoutParams(dp(6), dp(6)).apply {
                    marginEnd = dp(7)
                }
            },
        )
        statusRow.addView(
            TextView(context).apply {
                text = if (isHe) "מדיניות אבטחה פעילה" else "Security Policy Active"
                textSize = 12f
                setTextColor(textDim)
            },
        )
        topBar.addView(statusRow)
        root.addView(topBar)

        // Top hairline divider
        root.addView(makeHairline(context, divider))

        // 2. Center editorial content block (weighted so actions pin cleanly to bottom)
        val mainBlock = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL or startGravity
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f,
            )
        }

        // Crisp 44dp square rounded lock emblem (system surface + hairline border)
        mainBlock.addView(
            LockIconBoxView(context, surface, border, textPrimary).apply {
                layoutParams = LinearLayout.LayoutParams(dp(46), dp(46)).apply {
                    bottomMargin = dp(20)
                }
            },
        )

        // Editorial headline
        mainBlock.addView(
            TextView(context).apply {
                text = if (isHe) "הגישה ל$appName חסומה" else "Access to $appName is Blocked"
                textSize = 27f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(textPrimary)
                gravity = startGravity
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(10) }
            },
        )

        // Calm restrained subtitle
        mainBlock.addView(
            TextView(context).apply {
                text = if (isHe) {
                    "יישום זה אינו מורשה לפעול בהתאם להגדרות ההגנה המוגדרות למכשיר."
                } else {
                    "This application is not permitted under the protection policy configured for this device."
                }
                textSize = 14.5f
                setLineSpacing(dp(4).toFloat(), 1f)
                setTextColor(textMuted)
                gravity = startGravity
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(26) }
            },
        )

        // Swiss key-value policy table (hairline rows, zero clutter)
        mainBlock.addView(makeHairline(context, divider))
        mainBlock.addView(
            makeSpecRow(
                context = context,
                label = if (isHe) "יישום" else "Application",
                value = appName,
                labelColor = textDim,
                valueColor = textPrimary,
                dp = dp,
            ),
        )
        mainBlock.addView(makeHairline(context, divider))
        mainBlock.addView(
            makeSpecRow(
                context = context,
                label = if (isHe) "רמת הגנה" else "Protection Tier",
                value = levelLabel,
                labelColor = textDim,
                valueColor = textPrimary,
                dp = dp,
            ),
        )
        mainBlock.addView(makeHairline(context, divider))
        mainBlock.addView(
            makeSpecRow(
                context = context,
                label = if (isHe) "שכבת אכיפה" else "Enforcement",
                value = if (isHe) "חסימת אפליקציה + DNS" else "App Lock + DNS",
                labelColor = textDim,
                valueColor = textPrimary,
                dp = dp,
            ),
        )
        mainBlock.addView(makeHairline(context, divider))

        root.addView(mainBlock)

        // 3. Pinned bottom action stack
        val actions = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
        }

        actions.addView(
            TextView(context).apply {
                text = if (isHe) "חזרה למסך הבית" else "Return to Home"
                textSize = 15f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(primaryBtnText)
                gravity = Gravity.CENTER
                setPadding(dp(20), dp(15), dp(20), dp(15))
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = dp(12).toFloat()
                    setColor(primaryBtnBg)
                }
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(10) }
                setOnClickListener { onReturnHome() }
            },
        )

        actions.addView(
            TextView(context).apply {
                text = if (isHe) "שליחת בקשת פתיחה" else "Request Unlock"
                textSize = 14f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(secondaryBtnText)
                gravity = Gravity.CENTER
                setPadding(dp(20), dp(13), dp(20), dp(13))
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = dp(12).toFloat()
                    setColor(secondaryBtnBg)
                    setStroke(dp(1), secondaryBtnBorder)
                }
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                )
                setOnClickListener { onRequestUnlock() }
            },
        )

        root.addView(actions)
        return root
    }

    private fun makeHairline(context: Context, color: Int): View = View(context).apply {
        setBackgroundColor(color)
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            maxOf(1, (context.resources.displayMetrics.density * 1f).toInt()),
        )
    }

    private fun makeSpecRow(
        context: Context,
        label: String,
        value: String,
        labelColor: Int,
        valueColor: Int,
        dp: (Int) -> Int,
    ): LinearLayout = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        setPadding(0, dp(13), 0, dp(13))
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        )
        addView(
            TextView(context).apply {
                text = label
                textSize = 13.5f
                setTextColor(labelColor)
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            },
        )
        addView(
            TextView(context).apply {
                text = value
                textSize = 13.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(valueColor)
            },
        )
    }

    /** Crisp 46dp monochrome rounded-square lock emblem (Apple / 1Password / Shomer+ style). */
    private class LockIconBoxView(
        context: Context,
        surfaceColor: Int,
        borderColor: Int,
        iconColor: Int,
    ) : View(context) {

        private val d = context.resources.displayMetrics.density

        private val boxFill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = surfaceColor
        }
        private val boxStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            color = borderColor
            strokeWidth = d * 1f
        }
        private val iconStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            color = iconColor
            strokeWidth = d * 1.8f
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val pad = d * 0.5f
            val boxRect = RectF(pad, pad, width - pad, height - pad)
            val corner = d * 12f
            canvas.drawRoundRect(boxRect, corner, corner, boxFill)
            canvas.drawRoundRect(boxRect, corner, corner, boxStroke)

            val cx = width / 2f
            val cy = height / 2f
            val bodyW = d * 14f
            val bodyH = d * 9.5f
            val bodyRect = RectF(cx - bodyW / 2f, cy - d * 0.5f, cx + bodyW / 2f, cy - d * 0.5f + bodyH)
            canvas.drawRoundRect(bodyRect, d * 2.2f, d * 2.2f, iconStroke)

            val shackleR = d * 4f
            val shackleRect = RectF(cx - shackleR, cy - d * 0.5f - shackleR * 1.9f, cx + shackleR, cy - d * 0.5f + shackleR * 0.1f)
            canvas.drawArc(shackleRect, 180f, 180f, false, iconStroke)
            canvas.drawLine(cx - shackleR, cy - d * 0.5f - shackleR * 0.9f, cx - shackleR, cy - d * 0.5f, iconStroke)
            canvas.drawLine(cx + shackleR, cy - d * 0.5f - shackleR * 0.9f, cx + shackleR, cy - d * 0.5f, iconStroke)
        }
    }
}
