# Shomer (`content-protection`) — Engineering & Safety Rules

## Critical Host-Safety Policy
1. **NEVER test system-level DNS, firewall, registry, or installer changes on the host OS.**
   - Do not run `ShomerSetup.exe` or `Shomer.exe` system-lock mode on the developer machine.
   - All E2E, database, and network-isolation tests MUST run inside Docker containers and clean up after themselves.
2. **Anti-Lockout Network Contract (Windows Client):**
   - **Bind-Before-Lock:** Verify port 53 is bound and responding to a live DNS self-query BEFORE changing any OS DNS or firewall setting.
   - **UDP Resilience:** Disable `SIO_UDP_CONNRESET` (`-1744830452`) on Windows UDP sockets; never exit the receive loop on transient socket errors; implement multi-upstream failover.
   - **Guaranteed Teardown:** Restore DHCP DNS on ALL adapters (IPv4 & IPv6), remove all `Shomer-*` firewall rules, remove HKLM browser DoH policies, and flush DNS on Disable, Exit, Sign Out, Crash, and Uninstall (`[UninstallRun]` in `ShomerSetup.iss`).
   - **Emergency Reset:** Maintain a 1-click **Emergency Network Reset** in the UI, Tray, Start Menu (`--emergency-reset`), and standalone `Reset-ShomerNetwork.ps1`.
3. **Database Portability:**
   - All persistent backend state lives in PostgreSQL via a single `DATABASE_URL` environment variable.
   - Local development runs `postgres:16-alpine` via `docker-compose.yml`. Switching to remote Postgres is a single-line `DATABASE_URL` change.
4. **TDD, Domain Separation & Strict Lint (`.agents/rules/tdd-and-domain-architecture.md`):**
   - Follow `GLOSSARY.md` canonical terminology and all accepted ADRs in `docs/adr/`.
   - Develop in vertical slices using Red → Green TDD at pre-agreed public seams (never mock internal collaborators or test private helpers).
   - Respect ESLint-enforced domain boundaries (`lib/domain/` pure, `app/api/` calls service seams only, `components/` never imports server runtime).
   - Every change must pass `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build` with 0 errors.
5. **Communication Language Policy (Mandatory):**
   - ALWAYS respond to the user in **Hebrew only** (`עברית בלבד`), even when the user writes in English. Keep code identifiers, file paths, and technical terms accurate, while all explanations and responses are strictly in Hebrew.
6. **Git Flow, PR & Release Governance (Mandatory — ADR-0035):**
   - **Branch Promotion Flow:** `feat/* | fix/* | docs/*` → PR into **`develop`** → PR into **`staging`** (QA / Android & Windows VMs) → PR into **`main`** (Production).
   - **NEVER merge into `main` or release a version/tag without explicit user approval first.** Every approved promotion from `staging` → `main` creates an official annotated tag starting from **`v0.0.0.1`**.
   - **NEVER delete branches** (`--delete-branch` is forbidden). Every feature/fix/docs branch must remain preserved on GitHub so the full development history stays visible.
