# Contributing to Shomer+

Thank you for helping make clean, private, zero-cost content protection accessible to everyone.

## Ground Rules

1. **Never break a user's internet (Anti-Lockout Invariant).**
   Any change touching DNS, firewall rules, browser policies, or installers MUST preserve all guarantees in [`docs/anti-lockout-safety.md`](./docs/anti-lockout-safety.md):
   - Bind port 53 and pass a live loopback self-query **before** changing any OS network setting.
   - Disable `SIO_UDP_CONNRESET` on Windows UDP sockets and never exit the receive loop on transient errors.
   - Restore DHCP DNS (all adapters, IPv4 & IPv6), remove `Shomer-*` firewall rules, and clear HKLM DoH keys on Pause, Exit, Sign Out, Crash, and Uninstall (`[UninstallRun]`).
2. **Docker-only isolation for system tests.**
   Never write tests that modify the developer's host OS DNS, firewall, or registry. Use `infra/test-env/` Docker runners and always clean up containers in `finally`.
3. **No secrets, compiled binaries, or local databases in Git.**
   Never commit `.env.local`, `.exe` installers, `.mp4`/`.webm` recordings, or local JSON/SQLite dumps.
4. **Database portability.**
   All persistent state belongs in PostgreSQL via `DATABASE_URL` (`apps/web/lib/server/db.ts`). Schema changes must be idempotent (`CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`).

## Local Setup

```bash
docker compose up -d postgres
cp apps/web/.env.example apps/web/.env.local
cd apps/web
pnpm install
pnpm dev
```

## Required Checks Before Opening a PR

```bash
# 1. Web typecheck, lint, unit + Postgres tests, and production build
cd apps/web
pnpm exec tsc --noEmit
pnpm exec eslint .
pnpm test
pnpm build

# 2. If you changed DNS/filter logic, run the 900K+ Evals suite
cd ../..
node infra/evals/run-100k-evals.mjs

# 3. If you changed core/windows-desktop, verify clean publish & safe high-port self-test
cd core/windows-desktop
dotnet publish ShomerDesktop.csproj -c Release -r win-x64 --self-contained true -o publish-app
./publish-app/Shomer.exe --self-test
```

## Pull Request Process

1. Fork the repository and create a focused branch (`feat/...`, `fix/...`, `docs/...`).
2. Keep PRs small and single-purpose.
3. Fill out the PR template completely, including verification output.
4. Direct pushes to `main` are restricted — all changes go through Pull Request review.
