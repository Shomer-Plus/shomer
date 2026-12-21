package org.shomer.protection

import android.content.Context
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import org.shomer.android.AppGuardMatcher

/**
 * Unified Flagship Dark-Titanium / Light-Studio Block Screen for BOTH:
 * 1. `ChannelGuardService` (`TYPE_ACCESSIBILITY_OVERLAY` full-screen interactive curtain on POCO/HyperOS)
 * 2. `BlockedAppActivity` (fallback full-screen Activity)
 *
 * Matches Shomer+'s MainActivity & Web Control Plane design tokens (`#070A0D` obsidian, `#0E1318` card,
 * `#1E2936` border, `#10B981` emerald accent, `24dp` card radius, `16dp` button radius, crisp RTL/LTR).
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

        val bg = if (isDark) Color.parseColor("#070A0D") else Color.parseColor("#F8FAFC")
        val cardBg = if (isDark) Color.parseColor("#0E1318") else Color.parseColor("#FFFFFF")
        val cardBorder = if (isDark) Color.parseColor("#1E2936") else Color.parseColor("#E2E8F0")
        val textPrimary = if (isDark) Color.parseColor("#F8FAFC") else Color.parseColor("#0F172A")
        val textMuted = if (isDark) Color.parseColor("#94A3B8") else Color.parseColor("#475569")
        val brand = if (isDark) Color.parseColor("#10B981") else Color.parseColor("#059669")
        val brandSoft = if (isDark) Color.parseColor("#0A2920") else Color.parseColor("#ECFDF5")
        val primaryBtnBg = if (isDark) Color.parseColor("#F8FAFC") else Color.parseColor("#0F172A")
        val primaryBtnText = if (isDark) Color.parseColor("#070A0D") else Color.parseColor("#FFFFFF")
        val secondaryBtnBg = if (isDark) Color.parseColor("#141B23") else Color.parseColor("#F1F5F9")
        val secondaryBtnBorder = if (isDark) Color.parseColor("#2B3A4B") else Color.parseColor("#CBD5E1")
        val secondaryBtnText = if (isDark) Color.parseColor("#E2E8F0") else Color.parseColor("#0F172A")

        val density = context.resources.displayMetrics.density
        val dp = { v: Int -> (v * density).toInt() }

        val root = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            layoutDirection = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
            setBackgroundColor(bg)
            setPadding(dp(22), dp(36), dp(22), dp(36))
        }

        // Compact 260ms browser-back shield mode (minimal centered emblem)
        if (!interactive) {
            root.addView(
                ShieldEmblemView(context, brand, brandSoft).apply {
                    layoutParams = LinearLayout.LayoutParams(dp(72), dp(72)).apply {
                        bottomMargin = dp(16)
                    }
                },
            )
            root.addView(
                TextView(context).apply {
                    text = if (isHe) "שומר+ · תוכן נחסם" else "Shomer+ · Content Blocked"
                    textSize = 18f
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

        // Top subtle brand pill
        root.addView(
            TextView(context).apply {
                text = if (isHe) "●  SHOMER+ · הגנה פעילה" else "●  SHOMER+ · PROTECTION ACTIVE"
                textSize = 11.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(brand)
                letterSpacing = 0.06f
                gravity = Gravity.CENTER
                setPadding(dp(14), dp(6), dp(14), dp(6))
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = dp(999).toFloat()
                    setColor(brandSoft)
                    setStroke(dp(1), brand)
                }
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(20) }
            },
        )

        // Elevated Dark-Titanium Card
        val card = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(24), dp(30), dp(24), dp(26))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(24).toFloat()
                setColor(cardBg)
                setStroke(dp(1), cardBorder)
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
        }

        // Vector Shield-Lock Emblem
        card.addView(
            ShieldEmblemView(context, brand, brandSoft).apply {
                layoutParams = LinearLayout.LayoutParams(dp(76), dp(76)).apply {
                    bottomMargin = dp(20)
                }
            },
        )

        // Dynamic Blocked App Headline
        card.addView(
            TextView(context).apply {
                text = if (isHe) "$appName חסומה" else "$appName is Blocked"
                textSize = 23f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(textPrimary)
                gravity = Gravity.CENTER
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(8) }
            },
        )

        // Policy Reason Badge
        card.addView(
            TextView(context).apply {
                text = if (isHe) "מדיניות פעילה: $levelLabel" else "Active Policy: $levelLabel"
                textSize = 12.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(brand)
                gravity = Gravity.CENTER
                setPadding(dp(12), dp(5), dp(12), dp(5))
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = dp(10).toFloat()
                    setColor(brandSoft)
                }
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(14) }
            },
        )

        // Calm explanation
        card.addView(
            TextView(context).apply {
                text = if (isHe) {
                    "הגישה לאפליקציה זו חסומה לפי הגדרות ההגנה שלך בשומר+. ניתן לשנות זאת בכל עת מלוח הבקרה או לשלוח בקשת פתיחה."
                } else {
                    "Access to this app is blocked by your Shomer+ protection rules. You can adjust this in the dashboard or submit an unlock request."
                }
                textSize = 14f
                setLineSpacing(dp(3).toFloat(), 1f)
                setTextColor(textMuted)
                gravity = Gravity.CENTER
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(26) }
            },
        )

        // Primary CTA: Return to Home
        card.addView(
            TextView(context).apply {
                text = if (isHe) "חזרה למסך הבית" else "Return to Home"
                textSize = 15.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(primaryBtnText)
                gravity = Gravity.CENTER
                setPadding(dp(20), dp(15), dp(20), dp(15))
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = dp(16).toFloat()
                    setColor(primaryBtnBg)
                }
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(10) }
                setOnClickListener { onReturnHome() }
            },
        )

        // Secondary CTA: Request Unlock in Shomer+
        card.addView(
            TextView(context).apply {
                text = if (isHe) "בקש פתיחה בשומר+" else "Request Unlock in Shomer+"
                textSize = 14.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(secondaryBtnText)
                gravity = Gravity.CENTER
                setPadding(dp(20), dp(13), dp(20), dp(13))
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = dp(16).toFloat()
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

        root.addView(card)
        return root
    }

    /** Crisp custom-drawn vector Shield + Lock emblem (no raster assets or raw emojis). */
    private class ShieldEmblemView(
        context: Context,
        private val strokeColor: Int,
        private val fillBgColor: Int,
    ) : View(context) {

        private val circleFill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = fillBgColor
        }
        private val circleStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            color = strokeColor
            strokeWidth = context.resources.displayMetrics.density * 2f
        }
        private val shieldStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            color = strokeColor
            strokeWidth = context.resources.displayMetrics.density * 2.4f
            strokeJoin = Paint.Join.ROUND
            strokeCap = Paint.Cap.ROUND
        }
        private val lockFill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = strokeColor
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val cx = width / 2f
            val cy = height / 2f
            val radius = (minOf(width, height) / 2f) - circleStroke.strokeWidth
            canvas.drawCircle(cx, cy, radius, circleFill)
            canvas.drawCircle(cx, cy, radius, circleStroke)

            // Draw shield outline
            val s = radius * 0.52f
            val shieldPath = Path().apply {
                moveTo(cx, cy - s * 1.05f)
                lineTo(cx + s * 0.92f, cy - s * 0.62f)
                lineTo(cx + s * 0.92f, cy + s * 0.08f)
                quadTo(cx + s * 0.92f, cy + s * 0.78f, cx, cy + s * 1.12f)
                quadTo(cx - s * 0.92f, cy + s * 0.78f, cx - s * 0.92f, cy + s * 0.08f)
                lineTo(cx - s * 0.92f, cy - s * 0.62f)
                close()
            }
            canvas.drawPath(shieldPath, shieldStroke)

            // Draw minimalist lock body inside shield
            val lw = s * 0.56f
            val lh = s * 0.44f
            val lockRect = RectF(cx - lw / 2f, cy - lh * 0.1f, cx + lw / 2f, cy + lh * 0.9f)
            canvas.drawRoundRect(lockRect, s * 0.12f, s * 0.12f, lockFill)

            // Draw lock shackle arc
            val shackleRect = RectF(cx - lw * 0.30f, cy - lh * 0.78f, cx + lw * 0.30f, cy + lh * 0.12f)
            canvas.drawArc(shackleRect, 180f, 180f, false, shieldStroke)
        }
    }
}
