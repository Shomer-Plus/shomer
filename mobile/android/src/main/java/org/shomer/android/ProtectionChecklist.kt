package org.shomer.android

/**
 * Pure, JVM-tested Gamban-style 3-Pillar protection checklist used by `MainActivity`'s hero CTA
 * and guided setup wizard.
 *
 * - Pillar 1: clean local DNS VPN ([vpnLive]).
 * - Pillar 2: `ChannelGuardService` AccessibilityService + `SYSTEM_ALERT_WINDOW` 0ms shield
 *   ([accessibilityOk] / [overlayOk], only required on flavors that ship ChannelGuard).
 * - Pillar 3: `ShomerAdminReceiver` Device Admin anti-uninstall lock ([deviceAdminOk]).
 * Plus OEM background survival ([batteryOk]) and no conflicting external Private DNS.
 *
 * The Chrome local CA certificate is deliberately NOT part of this checklist: forcing users to
 * install a MITM CA caused Chrome "Your connection is not private" errors.
 */
object ProtectionChecklist {

    /** Ordered exactly as the hero CTA guides the user, one step at a time. */
    enum class Step {
        VPN,
        ACCESSIBILITY,
        OVERLAY,
        DEVICE_ADMIN,
        BATTERY,
        PRIVATE_DNS,
    }

    data class State(
        val vpnLive: Boolean,
        val accessibilityOk: Boolean,
        val overlayOk: Boolean,
        val deviceAdminOk: Boolean,
        val batteryOk: Boolean,
        val privateDnsClean: Boolean,
        val requiredSteps: List<Step>,
    ) {
        fun isDone(step: Step): Boolean = when (step) {
            Step.VPN -> vpnLive
            Step.ACCESSIBILITY -> accessibilityOk
            Step.OVERLAY -> overlayOk
            Step.DEVICE_ADMIN -> deviceAdminOk
            Step.BATTERY -> batteryOk
            Step.PRIVATE_DNS -> privateDnsClean
        }

        val fullyProtected: Boolean
            get() = vpnLive && accessibilityOk && overlayOk && deviceAdminOk && batteryOk && privateDnsClean

        /** Next missing step in guided order, or `null` when fully protected. */
        val nextStep: Step?
            get() = requiredSteps.firstOrNull { !isDone(it) }

        val completedCount: Int
            get() = requiredSteps.count { isDone(it) }

        val totalCount: Int
            get() = requiredSteps.size
    }

    fun requiredSteps(hasChannelGuard: Boolean): List<Step> =
        if (hasChannelGuard) {
            Step.values().toList()
        } else {
            Step.values().filter { it != Step.ACCESSIBILITY && it != Step.OVERLAY }
        }

    /**
     * @param hasChannelGuard `BuildConfig.HAS_CHANNEL_GUARD` — when false, Accessibility and Overlay
     *   are not shipped on this flavor and are treated as satisfied.
     */
    fun evaluate(
        hasChannelGuard: Boolean,
        vpnLive: Boolean,
        accessibilityEnabled: Boolean,
        overlayGranted: Boolean,
        deviceAdminActive: Boolean,
        batteryUnrestricted: Boolean,
        privateDnsClean: Boolean,
    ): State = State(
        vpnLive = vpnLive,
        accessibilityOk = !hasChannelGuard || accessibilityEnabled,
        overlayOk = !hasChannelGuard || overlayGranted,
        deviceAdminOk = deviceAdminActive,
        batteryOk = batteryUnrestricted,
        privateDnsClean = privateDnsClean,
        requiredSteps = requiredSteps(hasChannelGuard),
    )
}
