package org.shomer.protection

import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

/**
 * Full-screen flagship Shomer+ Blocked App screen launched immediately when a blocked
 * application (YouTube, TikTok, Winner, Chrome, AI apps, etc.) is opened on Android (ADR-0022).
 */
class BlockedAppActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_BLOCKED_PACKAGE = "extra_blocked_package"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        supportActionBar?.hide()

        val prefs = ShomerPrefs(this)
        val pkg = intent?.getStringExtra(EXTRA_BLOCKED_PACKAGE) ?: ""

        val nightMode = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        val isDark = nightMode == Configuration.UI_MODE_NIGHT_YES
        val bg = if (isDark) Color.parseColor("#070A0D") else Color.parseColor("#F8FAFC")
        window.statusBarColor = bg
        window.navigationBarColor = bg

        setContentView(
            ShomerBlockScreenView.build(
                context = this,
                isHe = prefs.isHebrew,
                blockedPackage = pkg,
                policyLevel = prefs.policyLevel,
                interactive = true,
                onReturnHome = {
                    val home = Intent(Intent.ACTION_MAIN).apply {
                        addCategory(Intent.CATEGORY_HOME)
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK
                    }
                    startActivity(home)
                    finish()
                },
                onRequestUnlock = {
                    val reqIntent = Intent(this, MainActivity::class.java).apply {
                        putExtra(MainActivity.EXTRA_OPEN_UNLOCK_REQUEST, true)
                        putExtra(MainActivity.EXTRA_UNLOCK_TARGET_PACKAGE, pkg)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    }
                    startActivity(reqIntent)
                    finish()
                },
            ),
        )
    }
}
