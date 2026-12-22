package org.shomer.android

/**
 * Per-App Bypass Browser & Third-Party VPN Firewall Catalog (ADR-0032 Phase 4 / RethinkDNS Pattern).
 *
 * Identifies Android packages that include built-in VPNs, Tor routing, or proxy tunnels
 * capable of bypassing DNS/DOM filters so Shomer+ can block them at both the VpnService
 * and AppGuard layers while never falsely flagging essential apps.
 */
object BypassAppFirewallCatalog {
    val HIGH_RISK_BYPASS_PACKAGES: Set<String> = setOf(
        // Browsers with built-in VPN / proxy / Tor bypass
        "com.opera.browser",
        "com.opera.mini.native",
        "com.opera.gx",
        "org.torproject.torbrowser",
        "org.torproject.android", // Orbot
        "com.puffin.browser",
        "com.ucmobile.intl",
        "com.yandex.browser",
        // Third-party VPN, DoH override & proxy circumvention clients
        "app.intra",
        "com.celzero.bravedns", // RethinkDNS
        "io.nextdns.nextdns", // NextDNS
        "com.adguard.android", // AdGuard local VPN DNS override
        "com.psiphon3",
        "com.psiphon3.subscription",
        "org.getlantern.lantern",
        "com.cloudflare.onedotonedotonedotone", // 1.1.1.1 WARP
        "ch.protonvpn.android",
        "com.nordvpn.android",
        "com.expressvpn.vpn",
        "com.surfshark.vpnclient.android",
        "net.mullvad.mullvadvpn",
        "com.wireguard.android",
        "net.openvpn.openvpn",
        "de.blinkt.openvpn",
    )

    private val ESSENTIAL_PROTECTED_PACKAGES: Set<String> = setOf(
        "org.shomer.protection",
        "com.android.chrome",
        "com.whatsapp",
        "com.whatsapp.w4b",
        "com.waze",
        "com.google.android.gm",
    )

    fun isHighRiskBypassApp(packageName: String): Boolean {
        val pkg = packageName.trim().lowercase()
        if (pkg.isEmpty() || ESSENTIAL_PROTECTED_PACKAGES.contains(pkg)) {
            return false
        }
        return HIGH_RISK_BYPASS_PACKAGES.contains(pkg)
    }
}
