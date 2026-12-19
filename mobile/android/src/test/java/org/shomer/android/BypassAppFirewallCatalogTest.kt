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

    @Test
    fun appGuardMatcherBlocksBypassBrowsersAndVpnsInKosherStrictAndFamilyModes() {
        val kosher = AppGuardMatcher.defaultOfflineBlockedPackages("kosher", hideAppStore = true)
        val family = AppGuardMatcher.defaultOfflineBlockedPackages("family", hideAppStore = false)
        assertTrue(kosher.contains("com.opera.browser"))
        assertTrue(kosher.contains("com.psiphon3"))
        assertTrue(family.contains("org.torproject.torbrowser"))
        assertTrue(family.contains("ch.protonvpn.android"))
        assertFalse(kosher.contains("com.whatsapp"))
        assertFalse(family.contains("com.android.chrome"))
    }
}
