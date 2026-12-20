package org.shomer.android

/**
 * Pure, JVM-tested decision for the post-update "missing permission" action card shown at the top
 * of the paired Enterprise dashboard. Never drives an auto-popped dialog: the card is passive and
 * only acts on an explicit user tap (keeps cold-boot Android 14 E2E focus 100% green).
 */
object AppLockPermissionGuidance {

    data class State(
        val showCard: Boolean,
        val needsAccessibility: Boolean,
        val needsOverlay: Boolean,
    )

    const val TITLE_HE = "חסרה הרשאה לחסימת אפליקציות (YouTube / Netflix / Play Store) לפני פתיחה"
    const val TITLE_EN = "Missing permission to block apps (YouTube / Netflix / Play Store) before they open"

    fun evaluate(
        isEnterpriseFlavor: Boolean,
        isPaired: Boolean,
        accessibilityEnabled: Boolean,
        canDrawOverlays: Boolean,
    ): State {
        if (!isEnterpriseFlavor || !isPaired) return State(showCard = false, needsAccessibility = false, needsOverlay = false)
        val needsAccessibility = !accessibilityEnabled
        val needsOverlay = !canDrawOverlays
        return State(
            showCard = needsAccessibility || needsOverlay,
            needsAccessibility = needsAccessibility,
            needsOverlay = needsOverlay,
        )
    }
}
