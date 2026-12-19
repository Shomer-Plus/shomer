package org.shomer.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BypassAppFirewallCatalogTest {

    @Test
    fun flagsBuiltInVpnBrowsersAndCircumventionVpns() {
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("com.opera.browser"))
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("org.torproject.torbrowser"))
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("com.psiphon3"))
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("com.cloudflare.onedotonedotonedotone"))
        assertTrue(BypassAppFirewallCatalog.isHighRiskBypassApp("ch.protonvpn.android"))
    }

    @Test
    fun neverFlagsEssentialAppsOrShomerItself() {
        assertFalse(BypassAppFirewallCatalog.isHighRiskBypassApp("org.shomer.protection"))
        assertFalse(BypassAppFirewallCatalog.isHighRiskBypassApp("com.whatsapp"))
        assertFalse(BypassAppFirewallCatalog.isHighRiskBypassApp("com.android.chrome"))
        assertFalse(BypassAppFirewallCatalog.isHighRiskBypassApp("com.waze"))
        assertFalse(BypassAppFirewallCatalog.isHighRiskBypassApp(""))
    }
}
