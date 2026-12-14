# Anti-Lockout Network Safety Contract

A content filter must **never** leave a user disconnected from the internet. Every desktop build of Shomer+ enforces five non-negotiable engineering invariants:

1. **Bind-Before-Lock:**
   `InstallerOps.EnableSystemWideLockAsync()` refuses to modify Windows DNS or Firewall settings unless `DnsEngine` is actively bound to `127.0.0.1:53` **and** passes a live loopback DNS self-query (`shomer-health.local` → `127.0.0.1`).
2. **Windows UDP Resilience (`SIO_UDP_CONNRESET`):**
   `DnsEngine.cs` disables `SIO_UDP_CONNRESET` (`-1744830452`) immediately upon creating `UdpClient` and never exits `LoopAsync` on transient `SocketException` errors.
3. **No Broken `SYSTEM` Boot Tasks:**
   Shomer+ never registers a `SYSTEM` scheduled task that depends on per-user `%LOCALAPPDATA%` state.
4. **Guaranteed Teardown Everywhere:**
   Restores DHCP DNS on **all** adapters (IPv4 & IPv6, Up & Down), removes all `Shomer-*` firewall rules, deletes all 5 HKLM browser DoH policies (Chrome, Edge, Brave, Firefox), and flushes DNS on:
   - Pause / Disable Protection
   - Tray Exit or Sign Out
   - Unhandled Crash (`AppDomain.UnhandledException` / `Application.ThreadException`)
   - Windows Uninstall (`[UninstallRun]` in `ShomerSetup.iss`, auto-elevating if needed)
5. **1-Click Emergency Reset Everywhere:**
   - Inside `Shomer.exe` Dashboard & System Tray
   - Start Menu shortcut (`Shomer - Emergency Network Reset` → `Shomer.exe --emergency-reset`)
   - Standalone self-elevating PowerShell script: `Reset-ShomerNetwork.ps1` (bundled with the installer and downloadable from the web dashboard)
