<div align="center">

# Shomer+

**Clean internet on every device at home. Zero fees. Zero cloud. Zero lockouts.**

[![License: MIT](https://img.shields.io/badge/License-MIT-a3e635.svg?style=flat-square&labelColor=0b0f14)](./LICENSE)
[![Platforms](https://img.shields.io/badge/Platforms-Windows%20%7C%20iOS%20%7C%20macOS%20%7C%20Android%20%7C%20Linux-10b981.svg?style=flat-square&labelColor=0b0f14)](#platforms)
[![Blocklists](https://img.shields.io/badge/Domains-645%2C000%2B%20OISD%20%2B%20HaGeZi-14b8a6.svg?style=flat-square&labelColor=0b0f14)](#engine--benchmarks)
[![Anti-Lockout](https://img.shields.io/badge/Network%20Safety-Anti--Lockout%20Guaranteed-38bdf8.svg?style=flat-square&labelColor=0b0f14)](./docs/anti-lockout-safety.md)

[Architecture](./docs/architecture.md) · [Anti-Lockout Guarantee](./docs/anti-lockout-safety.md) · [Free Cloud Deploy](./DEPLOY.md) · [Contributing](./CONTRIBUTING.md) · [Security](./SECURITY.md)

</div>

---

## Why Shomer+

Commercial content filters charge steep monthly subscriptions, route all family browsing through closed cloud proxies, and often break your internet when uninstalled.

**Shomer+** flips the model:

- **100% On-Device Filtering:** All DNS filtering runs locally on your machine in `< 1ms` (`0.35ms` warm cache). Browsing history never leaves your device.
- **645,000+ Open-Source Domains:** Powered by [OISD NSFW](https://oisd.nl/) and [HaGeZi](https://github.com/hagezi/dns-blocklists) (Adult, Malware, Gambling, DoH/VPN Bypass) — verified at **0.000% false positives** across 126 critical banking, government, health, and developer sites.
- **Personal & Family Accounts:** Protect your own laptop and phone with **Time-Delay (24–72h)** or an **Accountability Partner PIN**, or manage an entire household with parent approvals and per-device rules.
- **Anti-Lockout by Design:** Bind-before-lock verification, multi-upstream failover, guaranteed network restore on exit/crash/uninstall, and a 1-click **Emergency Network Reset** everywhere.
- **Free Forever & Open Source:** MIT licensed. Self-host locally with Docker or deploy for `$0/mo` on Vercel + Neon Postgres.

---

## Platforms

| Platform | Delivery | Local Filtering | Account Sync | Safe Reset |
| :--- | :--- | :--- | :--- | :--- |
| **Windows 10/11** | Native installer (`ShomerSetup.exe`, .NET 8 + WebView2) | Local port-53 DNS + 645K OSS lists + TTL cache | Email/Password & `SHMR-XXXX` | UI + Tray + Start Menu + `Reset-ShomerNetwork.ps1` |
| **iOS / iPadOS** | Signed-ready `.mobileconfig` profile | Encrypted DoH + Built-in Content Filter + App Locks | Dashboard profile export | Profile removal / Guardian PIN |
| **macOS** | Native `.mobileconfig` profile | Encrypted DoH + WebContentFilter + Custom lists | Dashboard profile export | System Settings → Profiles |
| **Android** | Kotlin app (`mobile/android`) + Private DNS | Private DNS (DoT) + WhatsApp Channel Guard | Live `/api/sync/*` API | 1-tap Disconnect & Reset |
| **Linux** | `shomer-linux-setup.sh` (`systemd-resolved`) | Encrypted DoT + automatic rollback | Dashboard script export | `sudo bash shomer-linux-setup.sh --reset` |

---

## Engine & Benchmarks

Verified by our automated 900K+ evaluation harness ([`infra/evals/run-100k-evals.mjs`](./infra/evals/run-100k-evals.mjs)):

| Benchmark Suite | Scope | Verified Result |
| :--- | :--- | :--- |
| **Threat & Subdomain Recall** | 900,328 queries across 645,267 unique OSS rules | **100.00% recall** · `1,060,785 evals/sec` · `p50 = 0.80µs` |
| **Zero False-Positive Suite** | 126 critical banking, gov, health & dev domains | **0 / 126 (0.000% FP rate)** |
| **Live UDP DNS + TTL Cache** | 2,000 raw RFC 1035 UDP packets (`127.0.0.1`) | Cold `64.72ms` → Warm **`0.35ms`** (**187.5× speedup**) |
| **Control Plane & Postgres** | 30 unit + integration tests (`vitest`) | **30 / 30 passed** · 0 lint/type errors |

---

## Quickstart (Local Development)

> **Prerequisites:** Node.js 22+, `pnpm`, and Docker Desktop.

```bash
# 1. Start local PostgreSQL 16 (port 5439 — avoids conflicts with default 5432)
docker compose up -d postgres

# 2. Configure environment
cp apps/web/.env.example apps/web/.env.local

# 3. Install & run the control plane
cd apps/web
pnpm install
pnpm dev
```

Open `http://localhost:3000` (or `pnpm start -p 6002` after `pnpm build`).
Switching to a remote managed PostgreSQL (Neon, Supabase, RDS) is a **single-line `DATABASE_URL` change**.

---

## Repository Structure

```text
├── apps/web/              # Next.js 16 Control Plane, Dashboard, REST API & PostgreSQL layer
├── core/
│   ├── windows-desktop/   # .NET 8 + WebView2 Windows client, DnsEngine.cs & Inno Setup installer
│   ├── agent/             # Cross-platform Node DNS agent (used by Docker E2E & sandbox)
│   └── filter-engine/     # Experimental Rust DNS engine
├── mobile/android/        # Native Kotlin Android app (live sync, Private DNS, Channel Guard)
├── lists/builder/         # OISD + HaGeZi open-source blocklist fetcher & normalizer
├── infra/
│   ├── evals/             # 900K+ domain recall, zero-FP & UDP stress benchmark suite
│   ├── test-env/          # Isolated Docker E2E tests, live noVNC sandbox & Windows Sandbox config
│   └── docker-compose*.yml
└── docs/                  # Architecture & Anti-Lockout engineering documentation
```

---

## Testing & Verification

All network, DNS, and database tests run **strictly inside isolated Docker containers** and never modify your host machine's DNS, firewall, or registry (see [`AGENTS.md`](./AGENTS.md)).

```bash
# Unit + live PostgreSQL integration tests (30 tests)
cd apps/web && pnpm test

# Fetch 1M+ fresh OISD & HaGeZi open-source blocklists
node lists/builder/build-lists.mjs

# Run the 900,000+ Evals benchmark suite
node infra/evals/run-100k-evals.mjs

# Run isolated Linux Docker DNS E2E test (auto-cleans container)
node infra/test-env/run-docker-e2e.mjs
```

---

## Contributing & Security

We welcome pull requests, blocklist improvements, translations, and platform enhancements.

- Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) before opening a PR.
- Read [`SECURITY.md`](./SECURITY.md) for our vulnerability disclosure policy and anti-lockout invariants.
- Deploy your own instance for free in 3 minutes with [`DEPLOY.md`](./DEPLOY.md).

## License

MIT — see [`LICENSE`](./LICENSE).
