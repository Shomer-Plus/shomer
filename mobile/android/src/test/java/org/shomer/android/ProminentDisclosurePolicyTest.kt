package org.shomer.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ProminentDisclosurePolicyTest {

    @Test
    fun vpnAndAccessibilityDisclosuresGuaranteeZeroCloudLogsAndNoAdMonetization() {
        val vpn = ProminentDisclosurePolicy.specFor(ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE)
        val acc = ProminentDisclosurePolicy.specFor(ProminentDisclosurePolicy.SensitivePermission.ACCESSIBILITY_SERVICE)

        assertTrue(vpn.guaranteesZeroCloudLogs)
        assertTrue(vpn.guaranteesNoAdMonetization)
        assertTrue(vpn.bodyEn.contains("VpnService"))
        assertTrue(vpn.bodyHe.contains("VpnService"))

        assertTrue(acc.guaranteesZeroCloudLogs)
        assertTrue(acc.guaranteesNoAdMonetization)
        assertTrue(acc.bodyEn.contains("AccessibilityService"))
        assertTrue(acc.bodyHe.contains("נגישות"))
    }

    @Test
    fun blocksSystemPermissionPromptUntilExplicitUserConsent() {
        assertFalse(ProminentDisclosurePolicy.canRequestSystemPermission(false))
        assertTrue(ProminentDisclosurePolicy.canRequestSystemPermission(true))
    }
}
