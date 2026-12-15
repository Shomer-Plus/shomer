# Security Policy

Security, network safety, and user privacy are foundational to **Shomer+**. We take vulnerability reports seriously and appreciate responsible disclosure from the security community.

---

## Supported Versions

The following release lines currently receive security fixes:

| Version | Supported |
| :--- | :--- |
| `v0.0.x` (Active Open-Source Track) | :white_check_mark: Supported |
| Older pre-release / unversioned snapshots | :x: Not supported |

---

## Reporting a Vulnerability (Responsible Disclosure)

**Please do NOT open a public GitHub Issue for security vulnerabilities.**

Instead, report vulnerabilities privately through one of these channels:

1. **GitHub Security Advisories (Preferred):**
   Use the private vulnerability reporting form on this repository:
   `https://github.com/Shomer-Plus/shomer/security/advisories/new`
2. **Direct Maintainer Contact:**
   If you cannot use GitHub Security Advisories, contact the repository maintainer via their GitHub profile (`Shomer-Plus`) with the subject `[SECURITY] Shomer+ Vulnerability Report`.

### What to Include in Your Report

- Affected component (`apps/web`, `core/windows-desktop`, `mobile/android`, iOS/macOS `.mobileconfig`, Linux setup script, or `lists/builder`).
- Clear reproduction steps or a minimal proof of concept.
- Potential security or privacy impact (e.g., auth bypass, cross-Household data exposure, Enforcement Mode bypass, or Anti-Lockout regression).
- Suggested remediation or patch (optional, always appreciated).

### Our Response Commitment

- **Acknowledgment:** Within **48 hours** of receipt.
- **Triage & Impact Assessment:** Within **5 business days**.
- **Fix & Coordinated Disclosure:** We will work with you to verify a fix, release a patched version, and credit you in the release notes (unless you prefer to remain anonymous).

---

## Anti-Lockout Network Contract (Windows & Native Clients)

A content filter that breaks a family's internet connection or locks out a machine is a critical safety failure. Every Shomer+ native client is bound by our **Anti-Lockout Network Contract** ([ADR-0001](./docs/adr/0001-on-device-dns-with-anti-lockout-contract.md)):

1. **Bind-Before-Lock:** Before modifying any OS DNS or firewall setting, the client **must** bind local port `53` and pass a live DNS self-query verifying resolution works.
2. **UDP Resilience & Failover:** Windows UDP sockets disable `SIO_UDP_CONNRESET` (`-1744830452`), never terminate the receive loop on transient socket errors, and implement multi-upstream DNS failover.
3. **Guaranteed Teardown:** On **Disable**, **Exit**, **Sign Out**, **Crash**, or **Uninstall** (`[UninstallRun]` in `ShomerSetup.iss`), Shomer+ restores DHCP DNS on **all** network adapters (IPv4 & IPv6), removes all `Shomer-*` firewall rules, removes HKLM browser DoH policies, and flushes the OS DNS cache.
4. **1-Click Emergency Network Reset:** Always accessible via the desktop UI, System Tray, Start Menu (`--emergency-reset`), and the standalone `Reset-ShomerNetwork.ps1` script. On Android Device Owner installations, authorized Emergency Reset performs a guaranteed clean teardown of `DeviceOwnerHardening` restrictions.

Any bug that violates the Anti-Lockout Network Contract is treated as a **High-Severity Security/Safety Incident**.

---

## Zero-Browsing-History Privacy Commitment

Shomer+ is architected so that **neither Shomer+ nor any server operator can read your browsing history** ([ADR-0010](./docs/adr/0010-privacy-preserving-block-telemetry.md)):

- **100% On-Device DNS Filtering:** DNS filtering runs locally on your Device. Allowed queries are never routed through a Shomer+ cloud proxy and never uploaded to the control plane.
- **Privacy-Preserving Aggregate Telemetry (`PrivacyBlockStats`):** Optional dashboard statistics store **only** aggregate integer counters per blocked category (`adult`, `gambling`, `malware`, `social`, `youtube`, `images`, `custom`).
- **Strict Prohibition:** Shomer+ strictly forbids storing, logging, or transmitting allowed domains, visited URLs, page contents, or search queries.

Any code path or dependency that logs, persists, or exfiltrates user browsing history is treated as a **Critical Privacy Vulnerability** and will be removed immediately.
