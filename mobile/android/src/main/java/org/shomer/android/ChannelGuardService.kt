package org.shomer.android

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import org.shomer.protection.ShomerPrefs

class ChannelGuardService : AccessibilityService() {
    private val blockedLabels = setOf(
        "Channels",
        "Find channels",
        "ערוצים",
        "חיפוש ערוצים",
        "עדכונים",
        "Updates",
    )

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = event?.packageName?.toString() ?: return
        if (pkg != "com.whatsapp" && pkg != "com.whatsapp.w4b") return

        // Respect live synced policy from Shomer Control Plane (defaults to true)
        val prefs = ShomerPrefs(this)
        if (!prefs.blockWhatsAppChannels) return

        val root = rootInActiveWindow ?: return
        if (containsBlockedTab(root)) {
            performGlobalAction(GLOBAL_ACTION_BACK)
        }
    }

    private fun containsBlockedTab(node: AccessibilityNodeInfo): Boolean {
        val text = node.text?.toString()?.trim()
        val desc = node.contentDescription?.toString()?.trim()
        if ((text != null && text in blockedLabels) || (desc != null && desc in blockedLabels)) {
            if (node.isSelected || node.isFocused) {
                return true
            }
        }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            if (containsBlockedTab(child)) return true
        }
        return false
    }

    override fun onInterrupt() {}
}
