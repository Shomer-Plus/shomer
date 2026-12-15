package org.shomer.android

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import org.shomer.protection.ShomerPrefs

/**
 * Hardened WhatsApp Channel Guard Accessibility Service (ADR-0014).
 *
 * Delegates matching logic to pure `ChannelGuardMatcher` (SRP) and strictly recycles
 * AccessibilityNodeInfo nodes to prevent native memory leaks on Android 8-12.
 */
class ChannelGuardService : AccessibilityService() {

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = event?.packageName?.toString() ?: return
        if (pkg != "com.whatsapp" && pkg != "com.whatsapp.w4b") return

        val prefs = ShomerPrefs(this)
        if (!prefs.blockWhatsAppChannels) return

        val blockedLabels = prefs.channelGuardLabels
        val root = rootInActiveWindow ?: return
        try {
            if (containsBlockedChannelUi(root, blockedLabels)) {
                performGlobalAction(GLOBAL_ACTION_BACK)
            }
        } finally {
            safeRecycle(root)
        }
    }

    private fun containsBlockedChannelUi(
        node: AccessibilityNodeInfo,
        blockedLabels: Set<String>,
    ): Boolean {
        val text = node.text?.toString()
        val desc = node.contentDescription?.toString()

        // 1. Selected/focused Updates or Channels tab (including unread badge suffixes)
        if (node.isSelected || node.isFocused) {
            if (ChannelGuardMatcher.isBlockedTabLabel(text, blockedLabels) ||
                ChannelGuardMatcher.isBlockedTabLabel(desc, blockedLabels)
            ) {
                return true
            }
        }

        // 2. Deep-linked Channel directory screen headers
        if (ChannelGuardMatcher.isChannelDirectoryHeader(text) ||
            ChannelGuardMatcher.isChannelDirectoryHeader(desc)
        ) {
            return true
        }

        val count = node.childCount
        for (i in 0 until count) {
            val child = node.getChild(i) ?: continue
            try {
                if (containsBlockedChannelUi(child, blockedLabels)) return true
            } finally {
                safeRecycle(child)
            }
        }
        return false
    }

    @Suppress("DEPRECATION")
    private fun safeRecycle(node: AccessibilityNodeInfo) {
        try {
            node.recycle()
        } catch (_: Exception) {
        }
    }

    override fun onInterrupt() {}
}
