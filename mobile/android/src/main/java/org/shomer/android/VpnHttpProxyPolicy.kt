package org.shomer.android

import java.net.URI
import java.util.Locale

/**
 * Pure, JVM-tested decision for which (if any) Android 10+ HTTP proxy `ShomerVpnService`
 * attaches to the TUN via `VpnService.Builder.setHttpProxy(...)` (Gamban 3-Pillar, Pillar 1).
 *
 * Root cause fixed (POCO / Android 14 / Chrome 120+): auto-wiring the on-device MITM
 * [LocalFilteringProxy] (`127.0.0.1:8899`) whenever the local CA was installed made Chrome show
 * "Your connection is not private" on HSTS / pinned sites. Like Gamban, the default modes
 * (`local_on_device`, `cloud_zero_log_doh`) are now a CLEAN DNS-only VPN: every allowed site keeps
 * its REAL certificate. The local MITM proxy is strictly opt-in via [MODE_LOCAL_HTTPS_PROXY].
 */
object VpnHttpProxyPolicy {

    const val MODE_LOCAL_ON_DEVICE = "local_on_device"
    const val MODE_CLOUD_ZERO_LOG_DOH = "cloud_zero_log_doh"
    const val MODE_CLOUD_DEEP_PROXY = "cloud_deep_proxy"

    /** Advanced opt-in only: on-device TLS-intercepting proxy (requires a trusted local CA). */
    const val MODE_LOCAL_HTTPS_PROXY = "local_https_proxy"

    private const val DEFAULT_REMOTE_PROXY_PORT = 8080

    sealed class Decision {
        /** Clean DNS-only VPN — no HTTP proxy, zero TLS interception (default). */
        object None : Decision()

        /** Admin-configured remote Deep Proxy (`cloud_deep_proxy` + `customProxyUrl`). */
        data class RemoteProxy(val host: String, val port: Int) : Decision()

        /** Opt-in on-device MITM proxy ([LocalFilteringProxy] on `127.0.0.1:8899`). */
        object LocalMitmProxy : Decision()
    }

    fun normalizeMode(filteringMode: String?): String =
        filteringMode?.trim()?.lowercase(Locale.US)?.ifEmpty { null } ?: MODE_LOCAL_ON_DEVICE

    fun decide(
        filteringMode: String?,
        customProxyUrl: String?,
        localCaTrusted: Boolean,
    ): Decision {
        return when (normalizeMode(filteringMode)) {
            MODE_CLOUD_DEEP_PROXY -> parseRemoteProxy(customProxyUrl) ?: Decision.None
            MODE_LOCAL_HTTPS_PROXY -> if (localCaTrusted) Decision.LocalMitmProxy else Decision.None
            else -> Decision.None
        }
    }

    /** True when switching between two decisions requires rebuilding the TUN interface. */
    fun requiresTunRebuild(previous: Decision, next: Decision): Boolean = previous != next

    internal fun parseRemoteProxy(customProxyUrl: String?): Decision.RemoteProxy? {
        val raw = customProxyUrl?.trim().orEmpty()
        if (raw.isEmpty()) return null
        return try {
            val uri = URI(if (raw.contains("://")) raw else "http://$raw")
            val host = uri.host?.trim()?.takeIf { it.isNotEmpty() } ?: return null
            val port = if (uri.port in 1..65535) uri.port else DEFAULT_REMOTE_PROXY_PORT
            Decision.RemoteProxy(host, port)
        } catch (_: Exception) {
            null
        }
    }
}
