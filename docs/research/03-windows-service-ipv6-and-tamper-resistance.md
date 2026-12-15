# Research 03: Hardened Windows Architecture — `LocalSystem` Service, IPv6 & Tamper Resistance

> **Goal:** Eliminate all Windows Red-Team P0 vulnerabilities (Tray 1-click disarm, IPv6 DNS leak, reboot blackout, stale hardcoded category tables) using the proven architecture of **NextDNS CLI**, **AdGuard for Windows**, and **Simple DNSCrypt**.

---

## 1. Root Cause of Current Windows Vulnerabilities (`core/windows-desktop/`)
1. **Elevated Interactive GUI Anti-Pattern:** Running `Shomer.exe` as an elevated GUI process means Tray Pause/Exit bypasses `lockMode` and Guardian PIN with zero UAC prompt, AND a hard kill (`taskkill /F` / power loss) leaves NICs pinned to `127.0.0.1` with outbound port 53 firewalled while `HKCU\Run` restarts unprivileged on port `15353`.
2. **IPv4-Only DNS Binding & Firewall:** `DnsEngine.cs` binds `127.0.0.1:53` only; dual-stack networks leak all queries over IPv6 UDP/TCP 53.
3. **Policy Drift:** `DnsEngine.cs` duplicates hardcoded category tables (`"streaming"` instead of `"video"`) and ignores `effectiveDnsFilter`, `schedules`, `allowKosherTube`, and `SHOMER_ALWAYS_ACCESSIBLE_DOMAINS`.

---

## 2. Target SOLID Architecture (Tracked in Issue `#56`)

```mermaid
flowchart LR
    UI["Shomer.UI.exe (Unprivileged Tray / WebView)"] <-->|"Named Pipe IPC (ACL-protected)"| SVC["ShomerDnsService (Windows Service / LocalSystem)"]
    SVC -->|"127.0.0.1:53 & [::1]:53 (UDP+TCP)"| OS["Windows Network Stack (IPv4 + IPv6)"]
    SVC -->|"HTTPS /api/sync/policy (15s)"| CP["Shomer+ Control Plane"]
    SVC -->|"DoH Failover: 1.1.1.3 -> 94.140.14.15 -> 185.228.168.168"| UP["Family-Safe Upstream DNS"]
```

### Core Engineering Invariants
1. **Service + UI Split:**
   - `ShomerDnsService` runs as `LocalSystem` (`StartType = Automatic`, Windows Service Recovery = auto-restart after 1s/3s/5s) — survives reboots, sleep, user switching, and non-admin Task Manager kills.
   - `Shomer.UI.exe` runs unprivileged in user space and communicates over a secured Named Pipe; Pause/Uninstall requests require Guardian PIN verification against `/api/sync/verify-pin` when `lockMode != "unlocked"`.
2. **Dual-Stack IPv4 + IPv6 Enforcement:**
   - Bind BOTH `127.0.0.1:53` and `[::1]:53` (UDP + TCP).
   - Pin all active adapters to `('127.0.0.1', '::1')` AFTER Bind-Before-Lock self-query succeeds on both IPv4 & IPv6.
   - Add Windows Firewall outbound block rules for **both IPv4 and IPv6** ports `53` and `853` (and public DoH IPs on port `443`), allowing only `ShomerDnsService.exe` outbound.
3. **Single Source of Truth (`effectiveDnsFilter`):**
   - Delete duplicated hardcoded domain tables in `DnsEngine.cs`; consume `effectiveDnsFilter.blockedDomains`, `allowedDomains`, `upstreamDns`, `enforceSafeSearch`, and `policy.schedules` directly from `/api/sync/policy`.
   - Suppress `AAAA` (Type 28) & `HTTPS` (Type 65) on SafeSearch domains so IPv6/QUIC never bypasses `216.239.38.120`.
4. **Tamper-Resistant Storage:**
   - Move state from `%LocalAppData%\Shomer\state.json` to `%ProgramData%\Shomer\state.dat` with Admin/SYSTEM-only NTFS ACLs and DPAPI encryption (`ProtectedData.Protect`) for `deviceToken`.
5. **Guaranteed Anti-Lockout Teardown:**
   - Maintain 1-click Emergency Reset (`Reset-ShomerNetwork.ps1` + `--emergency-reset` + `[UninstallRun]`) restoring DHCP IPv4+IPv6 DNS, removing all `Shomer-*` firewall rules, and clearing HKLM browser DoH policies.
