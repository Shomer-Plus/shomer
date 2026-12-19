package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ProminentDisclosurePolicyTest {

    private class InMemoryConsentStore : ProminentDisclosurePolicy.ConsentStore {
        val values = mutableMapOf<String, Boolean>()
        override fun isAccepted(key: String): Boolean = values[key] == true
        override fun markAccepted(key: String) {
            values[key] = true
        }
    }

    @Test
    fun vpnAndAccessibilityDisclosuresGuaranteeZeroCloudLogsAndNoAdMonetization() {
        val vpn = ProminentDisclosurePolicy.specFor(ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE)
        val acc = ProminentDisclosurePolicy.specFor(ProminentDisclosurePolicy.SensitivePermission.ACCESSIBILITY_SERVICE)

        assertTrue(vpn.guaranteesZeroCloudLogs)
        assertTrue(vpn.guaranteesNoAdMonetization)
        assertTrue(vpn.bodyEn.contains("VpnService"))
        assertTrue(vpn.bodyHe.contains("VpnService"))
        assertTrue(vpn.bulletsHe.isNotEmpty())
        assertTrue(vpn.bulletsEn.isNotEmpty())

        assertTrue(acc.guaranteesZeroCloudLogs)
        assertTrue(acc.guaranteesNoAdMonetization)
        assertTrue(acc.bodyEn.contains("AccessibilityService"))
        assertTrue(acc.bodyHe.contains("נגישות"))
        assertTrue(acc.bulletsHe.isNotEmpty())
        assertTrue(acc.bulletsEn.isNotEmpty())
    }

    @Test
    fun blocksSystemPermissionPromptUntilExplicitUserConsent() {
        assertFalse(ProminentDisclosurePolicy.canRequestSystemPermission(false))
        assertTrue(ProminentDisclosurePolicy.canRequestSystemPermission(true))
    }

    @Test
    fun formatMessageIncludesBodyAndBulletPointsInHebrewAndEnglish() {
        val vpn = ProminentDisclosurePolicy.VPN_DISCLOSURE
        val heMessage = ProminentDisclosurePolicy.formatMessage(vpn, isHebrew = true)
        val enMessage = ProminentDisclosurePolicy.formatMessage(vpn, isHebrew = false)

        assertTrue(heMessage.contains(vpn.bodyHe))
        assertTrue(heMessage.contains("• ${vpn.bulletsHe.first()}"))
        assertTrue(enMessage.contains(vpn.bodyEn))
        assertTrue(enMessage.contains("• ${vpn.bulletsEn.first()}"))
        assertEquals("מאשר וממשיך", ProminentDisclosurePolicy.ACCEPT_LABEL_HE)
        assertEquals("לא עכשיו", ProminentDisclosurePolicy.DECLINE_LABEL_HE)
    }

    @Test
    fun evaluateGateReturnsExpectedActionAndPreferenceKeys() {
        val vpnPending = ProminentDisclosurePolicy.evaluateGate(
            ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE,
            alreadyAccepted = false,
        )
        assertEquals(ProminentDisclosurePolicy.GateAction.SHOW_DISCLOSURE, vpnPending.action)
        assertEquals("prominent_disclosure_vpn_accepted", vpnPending.preferenceKey)

        val vpnAccepted = ProminentDisclosurePolicy.evaluateGate(
            ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE,
            alreadyAccepted = true,
        )
        assertEquals(ProminentDisclosurePolicy.GateAction.PROCEED_DIRECTLY, vpnAccepted.action)

        val accPending = ProminentDisclosurePolicy.evaluateGate(
            ProminentDisclosurePolicy.SensitivePermission.ACCESSIBILITY_SERVICE,
            alreadyAccepted = false,
        )
        assertEquals(ProminentDisclosurePolicy.GateAction.SHOW_DISCLOSURE, accPending.action)
        assertEquals("prominent_disclosure_accessibility_accepted", accPending.preferenceKey)

        val accAccepted = ProminentDisclosurePolicy.evaluateGate(
            ProminentDisclosurePolicy.SensitivePermission.ACCESSIBILITY_SERVICE,
            alreadyAccepted = true,
        )
        assertEquals(ProminentDisclosurePolicy.GateAction.PROCEED_DIRECTLY, accAccepted.action)
    }

    @Test
    fun vpnConsentGateBlocksUntilAcceptedAndPersistsForFutureCalls() {
        val store = InMemoryConsentStore()
        val gate = ProminentDisclosurePolicy.ConsentGate(store)

        var disclosuresShown = 0
        var vpnPrepareInvocations = 0
        var pendingAccept: (() -> Unit)? = null
        var pendingDecline: (() -> Unit)? = null

        // 1. First tap: must show disclosure and NOT call VpnService.prepare
        val firstAction = gate.request(
            permission = ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE,
            onShowDisclosure = { spec, onAccept, onDecline ->
                disclosuresShown++
                assertEquals(ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE, spec.permission)
                pendingAccept = onAccept
                pendingDecline = onDecline
            },
            onProceed = { vpnPrepareInvocations++ },
        )
        assertEquals(ProminentDisclosurePolicy.GateAction.SHOW_DISCLOSURE, firstAction)
        assertEquals(1, disclosuresShown)
        assertEquals(0, vpnPrepareInvocations)
        assertFalse(store.isAccepted(ProminentDisclosurePolicy.KEY_VPN_ACCEPTED))

        // 2. User taps "לא עכשיו" (decline): nothing saved, VPN not started
        pendingDecline!!.invoke()
        assertFalse(store.isAccepted(ProminentDisclosurePolicy.KEY_VPN_ACCEPTED))
        assertEquals(0, vpnPrepareInvocations)

        // 3. User taps again and taps "מאשר וממשיך" (accept): saves consent and proceeds
        gate.request(
            permission = ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE,
            onShowDisclosure = { _, onAccept, _ ->
                disclosuresShown++
                pendingAccept = onAccept
            },
            onProceed = { vpnPrepareInvocations++ },
        )
        assertEquals(2, disclosuresShown)
        assertEquals(0, vpnPrepareInvocations)

        pendingAccept!!.invoke()
        assertTrue(store.isAccepted(ProminentDisclosurePolicy.KEY_VPN_ACCEPTED))
        assertEquals(1, vpnPrepareInvocations)

        // 4. Subsequent tap: proceeds directly without showing disclosure again
        val subsequentAction = gate.request(
            permission = ProminentDisclosurePolicy.SensitivePermission.VPN_SERVICE,
            onShowDisclosure = { _, _, _ -> disclosuresShown++ },
            onProceed = { vpnPrepareInvocations++ },
        )
        assertEquals(ProminentDisclosurePolicy.GateAction.PROCEED_DIRECTLY, subsequentAction)
        assertEquals(2, disclosuresShown)
        assertEquals(2, vpnPrepareInvocations)
    }

    @Test
    fun accessibilityConsentGateIsIndependentFromVpnAndPersistsOnAccept() {
        val store = InMemoryConsentStore()
        store.markAccepted(ProminentDisclosurePolicy.KEY_VPN_ACCEPTED)
        val gate = ProminentDisclosurePolicy.ConsentGate(store)

        var disclosuresShown = 0
        var settingsOpened = 0
        var acceptCallback: (() -> Unit)? = null

        // Accepting VPN must NOT bypass Accessibility disclosure
        val action = gate.request(
            permission = ProminentDisclosurePolicy.SensitivePermission.ACCESSIBILITY_SERVICE,
            onShowDisclosure = { spec, onAccept, _ ->
                disclosuresShown++
                assertEquals(ProminentDisclosurePolicy.SensitivePermission.ACCESSIBILITY_SERVICE, spec.permission)
                acceptCallback = onAccept
            },
            onProceed = { settingsOpened++ },
        )
        assertEquals(ProminentDisclosurePolicy.GateAction.SHOW_DISCLOSURE, action)
        assertEquals(1, disclosuresShown)
        assertEquals(0, settingsOpened)
        assertFalse(store.isAccepted(ProminentDisclosurePolicy.KEY_ACCESSIBILITY_ACCEPTED))

        // Accept Accessibility disclosure -> persists key and opens Accessibility Settings
        acceptCallback!!.invoke()
        assertTrue(store.isAccepted(ProminentDisclosurePolicy.KEY_ACCESSIBILITY_ACCEPTED))
        assertEquals(1, settingsOpened)

        // Subsequent tap -> opens Accessibility Settings directly
        val secondAction = gate.request(
            permission = ProminentDisclosurePolicy.SensitivePermission.ACCESSIBILITY_SERVICE,
            onShowDisclosure = { _, _, _ -> disclosuresShown++ },
            onProceed = { settingsOpened++ },
        )
        assertEquals(ProminentDisclosurePolicy.GateAction.PROCEED_DIRECTLY, secondAction)
        assertEquals(1, disclosuresShown)
        assertEquals(2, settingsOpened)
    }
}
