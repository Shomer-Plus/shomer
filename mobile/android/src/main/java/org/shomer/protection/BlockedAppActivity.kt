package org.shomer.protection

import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import org.shomer.android.AppGuardMatcher

/**
 * Full-screen calm Shomer+ Blocked App screen launched immediately when a blocked
 * application (YouTube, TikTok, Chrome, AI apps, etc.) is opened on Android (ADR-0022).
 */
class BlockedAppActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_BLOCKED_PACKAGE = "extra_blocked_package"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        supportActionBar?.hide()

        val prefs = ShomerPrefs(this)
        val isHe = prefs.isHebrew
        val pkg = intent?.getStringExtra(EXTRA_BLOCKED_PACKAGE) ?: ""
        val appLabel = AppGuardMatcher.friendlyAppName(pkg, isHe)

        val nightMode = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        val isDark = nightMode == Configuration.UI_MODE_NIGHT_YES
        val bg = if (isDark) Color.parseColor("#070A0D") else Color.parseColor("#F8FAFC")
        val textPrimary = if (isDark) Color.parseColor("#F8FAFC") else Color.parseColor("#0F172A")
        val textMuted = if (isDark) Color.parseColor("#94A3B8") else Color.parseColor("#475569")
        val brand = if (isDark) Color.parseColor("#10B981") else Color.parseColor("#059669")
        val brandSoft = if (isDark) Color.parseColor("#0A2920") else Color.parseColor("#ECFDF5")
        val btnBg = if (isDark) Color.parseColor("#F8FAFC") else Color.parseColor("#0F172A")
        val btnText = if (isDark) Color.parseColor("#070A0D") else Color.parseColor("#FFFFFF")

        window.statusBarColor = bg
        window.navigationBarColor = bg

        val dp = { v: Int -> (v * resources.displayMetrics.density).toInt() }

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            layoutDirection = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
            setBackgroundColor(bg)
            setPadding(dp(28), dp(40), dp(28), dp(40))
        }

        val shield = TextView(this).apply {
            text = "✓"
            textSize = 36f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(brand)
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(brandSoft)
                setStroke(dp(2), brand)
            }
            layoutParams = LinearLayout.LayoutParams(dp(84), dp(84)).apply {
                bottomMargin = dp(22)
            }
        }
        container.addView(shield)

        container.addView(
            TextView(this).apply {
                text = if (isHe) "$appLabel חסומה במכשיר זה" else "$appLabel is Blocked"
                textSize = 24f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(textPrimary)
                gravity = Gravity.CENTER
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(10) }
            },
        )

        container.addView(
            TextView(this).apply {
                text = if (isHe) {
                    "שומר+ חסם את הגישה לאפליקציה בהתאם להגדרות ההגנה שלך. לשינוי ההגדרה ניתן לעדכן בדשבורד האינטרנט."
                } else {
                    "Shomer+ blocked this application according to your protection policy. Update rules from the web dashboard."
                }
                textSize = 14.5f
                setTextColor(textMuted)
                gravity = Gravity.CENTER
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(28) }
            },
        )

        container.addView(
            TextView(this).apply {
                text = if (isHe) "חזרה למסך הבית" else "Return to Home"
                textSize = 15f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(btnText)
                gravity = Gravity.CENTER
                setPadding(dp(28), dp(15), dp(28), dp(15))
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = dp(16).toFloat()
                    setColor(btnBg)
                }
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                )
                setOnClickListener {
                    val home = Intent(Intent.ACTION_MAIN).apply {
                        addCategory(Intent.CATEGORY_HOME)
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK
                    }
                    startActivity(home)
                    finish()
                }
            },
        )

        setContentView(container)
    }
}
