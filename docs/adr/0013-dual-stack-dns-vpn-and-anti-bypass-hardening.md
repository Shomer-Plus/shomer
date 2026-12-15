# ADR-0013: Dual-Stack On-Device DNS VPN & Anti-Bypass Hardening

- **Status:** Accepted
- **Date:** 2026-12-15
- **Supersedes / Extends:** ADR-0001, ADR-0008, ADR-0009

## Context
A 4-agent Red-Team network audit revealed critical real-world bypasses in IPv4-only DNS filtering:
1. Dual-stack cellular & Wi-Fi networks leak IPv6 DNS queries around an IPv4-only TUN interface.
2. Chrome/Firefox DoH & hardcoded public resolvers (`8.8.8.8`, `1.1.1.1`) bypass `/32` TUN routes.
3. Failover to Quad9 (`9.9.9.9`) silently disables adult filtering because Quad9 is malware-only.
4. Upstream DNS TTLs (300–3600s) leave newly blocked sites reachable in Chrome's internal `HostResolver` cache.
5. `enforceSafeSearch` was previously a dead flag on Android, and `RECEIVE_BOOT_COMPLETED` had no receiver.

## Decision
1. **Dual-Stack IPv4 + IPv6 TUN DNS:** Configure both IPv4 (`10.215.173.2/32`) and IPv6 (`fd73:686f:6d65:72::2/128`) virtual DNS routes with full RFC 8200 IPv6 pseudo-header UDP checksums.
2. **Anti-Bypass Hardening:** Sinkhole hardcoded public DNS IPs (`8.8.8.8`, `1.1.1.1`, `9.9.9.9`, etc.) and block DoH canary/bootstrap domains (`use-application-dns.net`, `dns.google`, `cloudflare-dns.com`, `mask.icloud.com`).
3. **Family-Safe Failover Only:** Upstream chain is strictly adult-safe (`1.1.1.3` -> AdGuard Family `94.140.14.15` -> CleanBrowsing Family `185.228.168.168`).
4. **Local SafeSearch VIP + 30s TTL Clamping:** Rewrite Google/Bing/YouTube SafeSearch queries locally, suppress `SVCB`/`HTTPS` (Type 64/65) with `NODATA`, and clamp upstream RR TTLs to 30s (preserving EDNS0 `OPT` Type 41).
5. **Boot Persistence:** Register `ShomerBootReceiver` (`BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`) and use `setAlwaysOnVpnPackage` on Device Owner devices.
6. **Binary Packet TDD:** Every RFC/network invariant is verified by automated JVM binary packet tests (`DnsPacketProcessorTest.kt`) in CI.

## Consequences
- Eliminates IPv6, DoH, reboot, SafeSearch, and stale-cache bypasses at `$0` cost and zero cloud latency.
- DNS-only filtering still cannot strip inline `base64` images embedded in allowed HTML pages (documented transparently to users).
