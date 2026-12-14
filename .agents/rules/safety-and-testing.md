# Shomer Project Safety & Testing Rules

## 1. NEVER Modify Host Machine Network, DNS, Firewall, or Registry
- **NEVER** install or run `ShomerSetup.exe`, `Shomer.exe` (in system-lock/admin mode), `Set-DnsClientServerAddress`, `New-NetFirewallRule`, or HKLM browser DoH policy modifications directly on the developer's host machine.
- **NEVER** leave any host network adapter pointing at `127.0.0.1` or `::1`, or add outbound port 53/853 firewall block rules on the host.
- If a DNS engine test must run on the host, it may ONLY bind an unprivileged high port (e.g., `15353+`) in `--self-test` mode without touching OS DNS, Firewall, Registry, or Scheduled Tasks.

## 2. Docker-Only Isolated Testing & Mandatory Cleanup
- All integration tests, database tests (PostgreSQL), DNS filtering tests, and end-to-end tests MUST run inside isolated Docker containers.
- Always clean up ephemeral test containers, temporary networks, and temporary volumes immediately after tests finish (`docker rm -f`, `docker compose down`, etc.).

## 3. Fail-Safe Anti-Lockout Architecture (Mandatory Invariants)
Every desktop/system client in this repository MUST uphold all of the following invariants:
1. **Bind-Before-Lock:** Never modify OS DNS or firewall rules until the local DNS server is confirmed bound on port 53 AND passes a live loopback self-query test.
2. **Windows UDP Resilience:** Always disable `SIO_UDP_CONNRESET` (`-1744830452`) on Windows UDP sockets. Never terminate the DNS receive loop on a transient `SocketException`. Always return `SERVFAIL` on upstream failure instead of silently dropping queries, and implement multi-upstream failover.
3. **Atomic Backup & Guaranteed Restore:** Back up original adapter DNS settings before changing them. Restore original DNS (DHCP/automatic on ALL adapters, IPv4 & IPv6), remove all `Shomer-*` firewall rules, remove HKLM browser DoH policies, remove scheduled tasks, and flush DNS on:
   - User clicking **Disable / Pause Protection**
   - User clicking **Exit** or **Sign Out / Switch Account**
   - Unhandled crash (`AppDomain.UnhandledException` / `Application.ThreadException`)
   - Windows uninstallation (`ShomerSetup.iss` `[UninstallRun]` — MUST execute cleanup and NEVER silently skip when non-admin)
4. **One-Click Emergency Reset Everywhere:** Always provide an unmistakable **Emergency Reset Network** button in the desktop UI, system tray menu, Start Menu shortcut (`Shomer.exe --emergency-reset`), and a standalone `Reset-ShomerNetwork.ps1` recovery script installed alongside the app.
5. **No Broken `SYSTEM` Scheduled Tasks:** Never create a `SYSTEM` boot task that depends on per-user `%LOCALAPPDATA%` state. Protection may only lock OS DNS when the local DNS listener is actively running and healthy.

## 4. Database Portability
- Use PostgreSQL via a single `DATABASE_URL` environment variable.
- Local development uses Docker PostgreSQL (`docker compose up -d postgres`).
- Migrating to any remote/managed PostgreSQL (Supabase, Neon, RDS, Railway, etc.) must require only changing `DATABASE_URL` in `.env`.
