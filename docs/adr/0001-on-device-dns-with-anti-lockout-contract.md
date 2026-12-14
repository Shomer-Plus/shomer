---
status: accepted
---

# On-Device DNS Filtering with Mandatory Anti-Lockout Contract

Shomer+ enforces web filtering locally on each Device (via an on-device DNS engine on Windows/Android and native DNS/WebContent profiles on Apple) rather than routing all user traffic through a centralized cloud VPN or HTTPS MITM proxy. Every Windows network mutation is strictly governed by the Anti-Lockout Contract: bind and self-query port 53 before changing OS DNS, and guarantee full DHCP/firewall teardown on disable, exit, crash, uninstall, or 1-click Emergency Reset.

## Considered Options

- **Centralized Cloud VPN / WireGuard Tunnel (e.g., traditional ISP/cloud filters):** Enables deep packet inspection and uniform control across OSes, but requires expensive, high-bandwidth relay servers that violate our zero/low-cost infrastructure goal and centralizes user browsing traffic.
- **Local HTTPS MITM Proxy (installing a root CA on the device):** Enables URL-path and image-level inspection inside HTTPS (such as selectively stripping images inside arbitrary websites), but breaks certificate pinning in banking apps, triggers OS security warnings, and creates a severe security liability if the CA key leaks.
- **On-Device DNS + OS-Native Controls (Chosen):** Zero bandwidth relay cost, sub-millisecond cached resolution (`0.35ms` warm), full user privacy, and compatibility with banking/business apps.

## Consequences

- **No URL-path or intra-page inspection on standard HTTPS:** Filtering operates at the domain level (645K+ OISD/HaGeZi domains) plus SafeSearch/restricted-mode DNS CNAMEs (e.g., `forcesafesearch.google.com`, `restrict.youtube.com`). Blocking Google Images requires either domain/URL rules in Supervised/Device Owner mode or blocking image-host domains (`encrypted-tbn*.gstatic.com`).
- **Windows lockout risk is a P0 invariant:** Because a crashed local DNS server leaves a Windows host with no internet, `Bind-Before-Lock`, `SIO_UDP_CONNRESET` suppression, multi-upstream failover, `[UninstallRun]` teardown, and `Reset-ShomerNetwork.ps1` are non-negotiable invariants enforced by `AGENTS.md`.
