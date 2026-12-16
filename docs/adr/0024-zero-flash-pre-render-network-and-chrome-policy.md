# ADR-0024: Zero-Flash Pre-Render Network & Browser Blocking

- **Status:** Accepted
- **Date:** 2026-12-16
- **Extends:** ADR-0021, ADR-0022, ADR-0023

## Context
A 3-agent architectural survey comparing Internet Rimon, NetFree, Hadran, AdGuard for Android, RethinkDNS, and NetGuard against Shomer+ Android `v0.6.1` identified six concrete reasons content could flash before being censored:
1. `QTYPE_HTTPS (65)` / `QTYPE_SVCB (64)` records were only suppressed for 14 hardcoded hosts, letting Chrome receive `alpn=h3` (QUIC) and ECH/IP hints for all other domains.
2. `restartLocalDnsVpn()` tore down the TUN before establishing a new one, creating a DNS leak window on every policy sync, and `flushBlockedCounter()` wrote `SharedPreferences` on every blocked DNS packet.
3. `DeviceOwnerHardening` did not push Chrome Managed Policies (`URLBlocklist`, `QuicAllowed=false`, `DnsOverHttpsMode="off"`, `ForceGoogleSafeSearch=true`).
4. `ChannelGuardService` had an 80ms `notificationTimeout`, did not intercept Google tab pills on `TYPE_VIEW_CLICKED`, and had no instant opaque `TYPE_ACCESSIBILITY_OVERLAY` shield while `GLOBAL_ACTION_HOME`/`BACK` completed.
5. `cloud_deep_proxy` mode (`services/shomer-proxy/`) was not yet wired into Android 10+ `VpnService.Builder.setHttpProxy(ProxyInfo)`.

## Decision
Implement all five pre-render hardening upgrades in `v0.7.0` (`versionCode 30`):
1. **Global DNS `HTTPS`/`SVCB` (Type 64/65) Suppression & Regional Google SafeSearch** in `DnsPacketProcessor.kt` (plus `10s` TTL clamp).
2. **Atomic Zero-Gap Policy Swap + Off-Hot-Path Counter Flush + `setHttpProxy` Wiring** in `ShomerVpnService.kt` (no TUN teardown on normal policy sync; automatic `ProxyInfo` wiring when `cloud_deep_proxy` + `customProxyUrl` is configured).
3. **Device Owner Managed Chrome Restrictions** in `DeviceOwnerHardening.kt` (`URLBlocklist` for Images/Videos/Shopping/AI Mode/`/aclk`, `QuicAllowed=false`, `DnsOverHttpsMode="off"`, `ForceGoogleSafeSearch=true`, `IncognitoModeAvailability=1`).
4. **Zero-Latency `ChannelGuardService.kt`:** `notificationTimeout="0"`, immediate `TYPE_VIEW_CLICKED` interception of blocked Google tab pills, shorter `220ms`/`350ms` debounce, and instant opaque `TYPE_ACCESSIBILITY_OVERLAY` shield during eject transitions.
