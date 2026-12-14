# Shomer (שומר) — Unified Cross-Platform Content Protection

Shomer is a bilingual (Hebrew RTL & English LTR), privacy-first content protection platform that combines a **Next.js + PostgreSQL Control Plane** with **on-device enforcement** across Windows, iOS, and Android:

- **Control Plane (`apps/web/`)** — Next.js + TypeScript dashboard and API backed by PostgreSQL (`DATABASE_URL`) for household policies, Guardian PIN protection, device pairing (`SHMR-XXXX`), and real-time policy sync.
- **Windows Desktop Client (`core/windows-desktop/`)** — Native Windows app & installer (`ShomerSetup.iss`) providing local port-53 DNS sinkhole filtering, SafeSearch enforcement, tamper-resistant lockdown, and offline policy caching.
- **iOS (`apps/web/lib/ios-profile-builder.ts`, `infra/`)** — Signed/supervised Apple `.mobileconfig` generator (`WebContentFilter`, encrypted DoH, app allowlists, `RemovalPassword`) with optional NanoMDM integration.
- **Android (`mobile/android/`)** — Android companion app and live `/api/android/policy/[id]` generator supporting Private DNS, Device Owner provisioning, and VPN/policy enforcement.

> **Privacy Guarantee:** Shomer does **not** collect or store browsing history on Shomer infrastructure. Only household policy rules sync to paired devices; allowed DNS queries resolve via encrypted DNS-over-HTTPS (Cloudflare `1.1.1.1 for Families` by default, configurable).

---

## Anti-Lockout Network Safety Guarantee (Windows Client)

System-level DNS filtering must **never** leave a user stranded without internet access. Shomer enforces a strict **Anti-Lockout Network Contract** on Windows:

1. **Bind-Before-Lock:** Before modifying any OS DNS adapter setting or firewall rule, Shomer binds local UDP port `53` and verifies it responds to a live DNS self-query.
2. **UDP Socket Resilience & Multi-Upstream Failover:** Disables `SIO_UDP_CONNRESET` (`-1744830452`) on Windows UDP sockets so ICMP unreachable packets never terminate the receive loop, catches transient socket errors without exiting, and automatically fails over across multiple upstream resolvers.
3. **Guaranteed Teardown on Every Exit Path:** Disabling protection, exiting the app, signing out, unexpected crashes, and uninstalling (`[UninstallRun]` in `ShomerSetup.iss`) all execute full network restoration:
   - Restores DHCP DNS on **all** active network adapters (IPv4 & IPv6)
   - Removes all `Shomer-*` Windows Firewall rules
   - Removes `HKLM` browser DoH override policies
   - Flushes the Windows DNS resolver cache
4. **1-Click Emergency Network Reset:** Always available from the app UI, System Tray, Start Menu (`Shomer.exe --emergency-reset`), and the standalone PowerShell recovery script at [`core/windows-desktop/Reset-ShomerNetwork.ps1`](core/windows-desktop/Reset-ShomerNetwork.ps1).

---

## Quickstart with Docker PostgreSQL

Prerequisites: **Docker Desktop**, **Node.js 22+**, and **pnpm 11+**.

```bash
# 1. Start local PostgreSQL 16 (port 5439 -> container 5432)
docker compose up -d postgres

# 2. Configure environment variables
cp apps/web/.env.example apps/web/.env.local

# 3. Install dependencies and start the Next.js control plane
cd apps/web
pnpm install
pnpm dev
```

The control plane will be available at `http://localhost:3000`. Database tables are initialized automatically on first connection.

---

## Single-Line Migration to Remote PostgreSQL

All persistent backend state lives in PostgreSQL behind a single `DATABASE_URL` environment variable. Moving from local Docker PostgreSQL to a managed cloud database (Supabase, Neon, AWS RDS, Google Cloud SQL, or self-hosted Postgres) requires changing **one line** in `apps/web/.env.local` (or your production environment):

```env
# Local Docker PostgreSQL (default in .env.example)
# DATABASE_URL=postgresql://shomer:shomer_dev_password@localhost:5439/shomer

# Production / Remote PostgreSQL (single-line swap)
DATABASE_URL=postgresql://<user>:<password>@<host>:5432/<database>?sslmode=require
```

Also set a strong 32+ character `SHOMER_SESSION_SECRET` and set `ENABLE_DEMO_ACCOUNT=false` in production.

---

## Docker-Isolated Testing

> **Host-Safety Policy:** Never run system-level DNS, firewall, registry, or installer tests (`ShomerSetup.exe` / system-lock mode) directly on a developer host machine. All database and network-isolation E2E tests run inside Docker containers and clean up automatically.

```bash
# 1. Start Docker PostgreSQL (if not already running)
docker compose up -d postgres

# 2. Run unit & PostgreSQL integration tests (Auth, Pairing, Guardian PIN, Concurrency, iOS/Android Profiles)
cd apps/web && pnpm test

# 3. Run typecheck, lint, and production build
cd apps/web && pnpm exec tsc --noEmit && pnpm exec eslint && pnpm build

# 4. Run isolated Docker Linux Container E2E (Port 53 DNS sinkhole + remote hot-reload)
node infra/test-env/run-docker-e2e.mjs
```

---

## Platform Status Matrix

| Platform | Status | Verified Capabilities | Next Hardware / Release Milestone |
| :--- | :--- | :--- | :--- |
| **Control Plane (`apps/web/`)** | **Production-Ready Architecture** | PostgreSQL persistence, session auth, Guardian PIN, pairing codes, iOS `.mobileconfig` & Android policy APIs, CI pipeline. | Production deployment with managed Postgres + custom domain. |
| **Windows (`core/windows-desktop/`)** | **Desktop Client + Installer** | Local DNS engine with Bind-Before-Lock, UDP resilience, multi-upstream failover, guaranteed teardown, Emergency Network Reset (`Reset-ShomerNetwork.ps1`), Inno Setup installer (`ShomerSetup.iss`). | EV/SignPath code signing & clean VM reboot verification. |
| **Linux / Docker (`core/agent/`)** | **Verified E2E in Docker** | Isolated Port 53 container: pairing, DNS blocking, SafeSearch VIP, live remote hot-reload, offline cache persistence. | `systemd` + `nftables` native packaging (`.deb` / `.rpm`). |
| **iOS (`iPhone / iPad`)** | **Profile Generator + NanoMDM** | Valid Apple `.mobileconfig` XML compiler (`allowAppInstallation`, `allowListedAppBundleIDs`, `WebContentFilter`, encrypted DoH, `RemovalPassword`) + `infra/docker-compose.yml` NanoMDM stack. | Physical Supervised iPhone test via Apple Configurator + APNs MDM cert. |
| **Android (`mobile/android/`)** | **Gradle Project + CI Build** | `AndroidManifest.xml`, `ShomerAdminReceiver` (Device Owner), `ChannelGuardService`, `ShomerVpnService`, Private DNS/policy endpoint, GitHub Actions APK build. | Signed release APK verification on physical Android device / emulator. |
