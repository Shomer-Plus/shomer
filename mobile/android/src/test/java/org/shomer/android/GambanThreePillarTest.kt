package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.shomer.android.ProtectionChecklist.Step

/**
 * Gamban 3-Pillar Architecture contract tests:
 * - Pillar 1: clean DNS-only VPN by default (NO MITM HTTP proxy -> zero Chrome TLS errors).
 * - Pillar 2: Browser URL-bar domain guard (blocked domains / Shorts) without touching TLS.
 * - Checklist: fullyProtected = VPN + Accessibility + Overlay + Device Admin + Battery + Private DNS
 *   (the Chrome CA certificate is NOT required).
 */
class GambanThreePillarTest {

    // ---------------------------------------------------------------------------------------
    // Pillar 1 — ShomerVpnService HTTP proxy decision (VpnHttpProxyPolicy)
    // ---------------------------------------------------------------------------------------

    @Test
    fun localOnDeviceModeNeverAttachesMitmProxyEvenWhenLocalCaIsTrusted() {
        val decision = VpnHttpProxyPolicy.decide(
            filteringMode = "local_on_device",
            customProxyUrl = "",
            localCaTrusted = true,
        )
        assertEquals(VpnHttpProxyPolicy.Decision.None, decision)
    }

    @Test
    fun cloudZeroLogDohModeNeverAttachesMitmProxyEvenWhenLocalCaIsTrusted() {
        val decision = VpnHttpProxyPolicy.decide(
            filteringMode = "cloud_zero_log_doh",
            customProxyUrl = "http://ignored.example:3128",
            localCaTrusted = true,
        )
        assertEquals(VpnHttpProxyPolicy.Decision.None, decision)
    }

    @Test
    fun blankOrUnknownModeDefaultsToCleanDnsOnlyVpn() {
        for (mode in listOf(null, "", "   ", "LOCAL_ON_DEVICE", "something_new")) {
            assertEquals(
                "mode=$mode must be clean DNS-only",
                VpnHttpProxyPolicy.Decision.None,
                VpnHttpProxyPolicy.decide(mode, null, localCaTrusted = true),
            )
        }
        assertEquals("local_on_device", VpnHttpProxyPolicy.normalizeMode(null))
        assertEquals("local_on_device", VpnHttpProxyPolicy.normalizeMode("  "))
    }

    @Test
    fun localHttpsProxyIsStrictlyOptInAndRequiresTrustedCa() {
        assertEquals(
            VpnHttpProxyPolicy.Decision.LocalMitmProxy,
            VpnHttpProxyPolicy.decide("local_https_proxy", "", localCaTrusted = true),
        )
        // Opt-in mode without a trusted CA must still never break Chrome HTTPS.
        assertEquals(
            VpnHttpProxyPolicy.Decision.None,
            VpnHttpProxyPolicy.decide("local_https_proxy", "", localCaTrusted = false),
        )
    }

    @Test
    fun cloudDeepProxyUsesAdminConfiguredRemoteProxyOnly() {
        assertEquals(
            VpnHttpProxyPolicy.Decision.RemoteProxy("proxy.shomer.example", 3128),
            VpnHttpProxyPolicy.decide("cloud_deep_proxy", "https://proxy.shomer.example:3128", localCaTrusted = true),
        )
        assertEquals(
            VpnHttpProxyPolicy.Decision.RemoteProxy("proxy.shomer.example", 8080),
            VpnHttpProxyPolicy.decide("cloud_deep_proxy", "proxy.shomer.example", localCaTrusted = false),
        )
        // Missing / invalid URL never silently falls back to the local MITM proxy.
        assertEquals(
            VpnHttpProxyPolicy.Decision.None,
            VpnHttpProxyPolicy.decide("cloud_deep_proxy", "", localCaTrusted = true),
        )
        assertEquals(
            VpnHttpProxyPolicy.Decision.None,
            VpnHttpProxyPolicy.decide("cloud_deep_proxy", "http://", localCaTrusted = true),
        )
    }

    @Test
    fun tunIsRebuiltOnlyWhenTheAttachedProxyActuallyChanges() {
        val none = VpnHttpProxyPolicy.Decision.None
        val local = VpnHttpProxyPolicy.Decision.LocalMitmProxy
        val remoteA = VpnHttpProxyPolicy.Decision.RemoteProxy("a.example", 8080)
        val remoteB = VpnHttpProxyPolicy.Decision.RemoteProxy("b.example", 8080)
        assertFalse(VpnHttpProxyPolicy.requiresTunRebuild(none, none))
        assertFalse(VpnHttpProxyPolicy.requiresTunRebuild(remoteA, VpnHttpProxyPolicy.Decision.RemoteProxy("a.example", 8080)))
        assertTrue(VpnHttpProxyPolicy.requiresTunRebuild(local, none))
        assertTrue(VpnHttpProxyPolicy.requiresTunRebuild(none, remoteA))
        assertTrue(VpnHttpProxyPolicy.requiresTunRebuild(remoteA, remoteB))
    }

    // ---------------------------------------------------------------------------------------
    // Pillar 2 — Browser URL-bar domain guard (AppGuardMatcher)
    // ---------------------------------------------------------------------------------------

    private val blocked = setOf("youtube.com", "tiktok.com", "netflix.com", "instagram.com")

    @Test
    fun urlBarGuardBlocksBlockedDomainsAndTheirSubdomains() {
        val urls = listOf(
            "m.youtube.com",
            "https://m.youtube.com/watch?v=abc",
            "youtube.com",
            "www.youtube.com/",
            "tiktok.com",
            "https://www.tiktok.com/@user/video/1",
            "netflix.com/il/",
            "HTTPS://WWW.NETFLIX.COM/browse",
            "instagram.com/reels",
        )
        for (url in urls) {
            assertTrue("$url must be blocked", AppGuardMatcher.isBlockedBrowserUrl(url, blocked, emptySet()))
        }
    }

    @Test
    fun urlBarGuardNeverInterceptsSafetyOrAllowedDomains() {
        val allowed = setOf("wikipedia.org", "kids.youtube.com")
        val urls = listOf(
            "dirshu.co.il",
            "https://www.dirshu.co.il/lesson/1",
            "gov.il",
            "https://www.gov.il/he",
            "wikipedia.org",
            "https://he.wikipedia.org/wiki/Test",
            // Explicit allow of a more specific subdomain wins over the parent block.
            "kids.youtube.com",
        )
        for (url in urls) {
            assertFalse(
                "$url must NOT be intercepted",
                AppGuardMatcher.isBlockedBrowserUrl(url, blocked + "dirshu.co.il" + "gov.il", allowed),
            )
        }
    }

    @Test
    fun urlBarGuardIgnoresSearchQueriesLookalikesAndInternalPages() {
        val urls = listOf(
            "how to block youtube.com",
            "notyoutube.com",
            "youtube.com.evil-lookalike.net",
            "chrome://newtab",
            "about:blank",
            "",
            null,
            "youtube",
        )
        for (url in urls) {
            assertFalse("$url must not match", AppGuardMatcher.isBlockedBrowserUrl(url, blocked, emptySet()))
        }
    }

    @Test
    fun urlBarGuardBlocksYoutubeShortsOnlyWhenEnabled() {
        val shorts = "https://m.youtube.com/shorts/abc123"
        assertTrue(AppGuardMatcher.isBlockedBrowserUrl(shorts, emptySet(), emptySet(), blockShorts = true))
        assertTrue(AppGuardMatcher.isBlockedBrowserUrl("youtube.com/shorts", emptySet(), emptySet(), blockShorts = true))
        assertFalse(AppGuardMatcher.isBlockedBrowserUrl(shorts, emptySet(), emptySet(), blockShorts = false))
        assertFalse(
            AppGuardMatcher.isBlockedBrowserUrl("https://m.youtube.com/watch?v=x", emptySet(), emptySet(), blockShorts = true),
        )
        // Even when youtube.com is allowed, /watch stays open while /shorts remains blocked if blockShorts = true.
        assertFalse(AppGuardMatcher.isBlockedBrowserUrl("https://m.youtube.com/watch?v=x", emptySet(), setOf("youtube.com"), blockShorts = true))
        assertTrue(AppGuardMatcher.isBlockedBrowserUrl(shorts, emptySet(), setOf("youtube.com"), blockShorts = true))
    }

    @Test
    fun urlBarGuardNeverBlocksTheShomerControlServer() {
        assertFalse(
            AppGuardMatcher.isBlockedBrowserUrl(
                "https://shomer-plus.onrender.com/dashboard",
                setOf("onrender.com"),
                emptySet(),
                criticalServerHost = "shomer-plus.onrender.com",
            ),
        )
    }

    @Test
    fun reusableBrowserDomainGuardMatchesStatelessHelper() {
        val guard = AppGuardMatcher.BrowserDomainGuard(blocked, setOf("dirshu.co.il"))
        assertTrue(guard.hasBlockedDomains)
        assertTrue(guard.isBlocked("m.youtube.com"))
        assertFalse(guard.isBlocked("dirshu.co.il"))
        assertFalse(AppGuardMatcher.BrowserDomainGuard(emptySet(), emptySet()).hasBlockedDomains)
    }

    @Test
    fun parseUrlBarTargetExtractsHostAndPath() {
        val t = AppGuardMatcher.parseUrlBarTarget("https://user@M.YouTube.com:443/shorts/x?a=1")
        assertEquals("m.youtube.com", t?.host)
        assertEquals("/shorts/x?a=1", t?.pathAndQuery)
        assertNull(AppGuardMatcher.parseUrlBarTarget("ftp://youtube.com"))
    }

    // ---------------------------------------------------------------------------------------
    // Gamban checklist — fullyProtected (ProtectionChecklist)
    // ---------------------------------------------------------------------------------------

    private fun enterprise(
        vpn: Boolean = true,
        accessibility: Boolean = true,
        overlay: Boolean = true,
        admin: Boolean = true,
        battery: Boolean = true,
        privateDns: Boolean = true,
    ) = ProtectionChecklist.evaluate(
        hasChannelGuard = true,
        vpnLive = vpn,
        accessibilityEnabled = accessibility,
        overlayGranted = overlay,
        deviceAdminActive = admin,
        batteryUnrestricted = battery,
        privateDnsClean = privateDns,
    )

    @Test
    fun fullyProtectedWithAllFourPillarsAndNoChromeCaCertificate() {
        val state = enterprise()
        assertTrue(state.fullyProtected)
        assertNull(state.nextStep)
        assertEquals(6, state.totalCount)
        assertEquals(6, state.completedCount)
    }

    @Test
    fun fullyProtectedRequiresEveryPillar() {
        assertFalse(enterprise(vpn = false).fullyProtected)
        assertFalse(enterprise(accessibility = false).fullyProtected)
        assertFalse(enterprise(overlay = false).fullyProtected)
        assertFalse(enterprise(admin = false).fullyProtected)
        assertFalse(enterprise(battery = false).fullyProtected)
        assertFalse(enterprise(privateDns = false).fullyProtected)
    }

    @Test
    fun heroCtaGuidesOneStepAtATimeInGambanOrder() {
        assertEquals(Step.VPN, enterprise(vpn = false, accessibility = false, admin = false).nextStep)
        assertEquals(Step.ACCESSIBILITY, enterprise(accessibility = false, overlay = false, admin = false).nextStep)
        assertEquals(Step.OVERLAY, enterprise(overlay = false, admin = false, battery = false).nextStep)
        assertEquals(Step.DEVICE_ADMIN, enterprise(admin = false, battery = false, privateDns = false).nextStep)
        assertEquals(Step.BATTERY, enterprise(battery = false, privateDns = false).nextStep)
        assertEquals(Step.PRIVATE_DNS, enterprise(privateDns = false).nextStep)
        assertEquals(
            listOf(Step.VPN, Step.ACCESSIBILITY, Step.OVERLAY, Step.DEVICE_ADMIN, Step.BATTERY, Step.PRIVATE_DNS),
            ProtectionChecklist.requiredSteps(hasChannelGuard = true),
        )
    }

    @Test
    fun standardFlavorWithoutChannelGuardSkipsAccessibilityAndOverlayButStillRequiresDeviceAdmin() {
        val state = ProtectionChecklist.evaluate(
            hasChannelGuard = false,
            vpnLive = true,
            accessibilityEnabled = false,
            overlayGranted = false,
            deviceAdminActive = false,
            batteryUnrestricted = true,
            privateDnsClean = true,
        )
        assertTrue(state.accessibilityOk)
        assertTrue(state.overlayOk)
        assertFalse(state.fullyProtected)
        assertEquals(ProtectionChecklist.Step.DEVICE_ADMIN, state.nextStep)
        assertEquals(4, state.totalCount)
        assertEquals(3, state.completedCount)
    }
}
