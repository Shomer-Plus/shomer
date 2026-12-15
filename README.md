<div align="center">

# Shomer+

**Free, Open-Source, On-Device Content Protection for Families, Individuals & Local Phone Shops**

[עברית (Hebrew)](./README.he.md) · [Live App](https://shomer-plus.onrender.com) · [Architecture](./docs/architecture.md) · [ADRs](./docs/adr/) · [Contributing](./CONTRIBUTING.md)

[![CI & Auto-Deploy](https://github.com/Shomer-Plus/shomer/actions/workflows/ci.yml/badge.svg)](https://github.com/Shomer-Plus/shomer/actions/workflows/ci.yml)
[![Build Android APK](https://github.com/Shomer-Plus/shomer/actions/workflows/build-android.yml/badge.svg)](https://github.com/Shomer-Plus/shomer/actions/workflows/build-android.yml)
[![Latest Release](https://img.shields.io/github/v/release/Shomer-Plus/shomer?color=10b981)](https://github.com/Shomer-Plus/shomer/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-0ea5e9.svg)](./LICENSE)
[![Automated Tests](https://img.shields.io/badge/Tests-87%20passing-10b981.svg)](./apps/web/tests)

</div>

---

## Why Shomer+?

Commercial content filters charge recurring monthly fees, funnel your family's traffic through opaque cloud proxies, lock you into proprietary hardware, and too often leave your machine without internet when disabled or uninstalled.

**Shomer+ is built on four non-negotiable principles:**

- **Free Forever for Anyone Who Needs Protection** — MIT-licensed core, self-hostable on any Postgres instance, and free on [shomer-plus.onrender.com](https://shomer-plus.onrender.com). Protection should never be paywalled behind steep subscriptions.
- **100% On-Device Privacy** — Filtering runs locally on the device (`< 1ms` warm DNS resolution) using 645,000+ open-source OISD & HaGeZi rules. No cloud proxy, no browsing history logs, no URLs or search queries ever leave your device.
- **Zero Hardware Lock-In** — Works on the Windows PCs, Android phones, iPhones, Macs, and Linux machines you already own — from lightweight DNS profiles up to hermetic Android Device Owner and iOS Supervised MDM.
- **Anti-Lockout Guarantee** — Every Windows client verifies live local port-53 DNS resolution *before* touching OS network settings, fails over across multiple upstreams, restores DHCP/firewall/DoH settings on exit, crash, or uninstall, and exposes a 1-click **Emergency Network Reset** everywhere.

---

## Architecture Overview

```mermaid
flowchart LR
  subgraph CP["Web Control Plane (Next.js + Postgres)"]
    UI["Household & Reseller Dashboard"]
    API["Policy Sync & Provisioning API"]
    DB[("PostgreSQL 16")]
    UI <--> API
    API <--> DB
  end

  subgraph Clients["Cross-Platform Devices"]
    WIN["Windows 10/11 (.NET 8 + WebView2)"]
    AND["Android Device Owner (Kotlin + DPM)"]
    IOS["iPhone / iPad (Supervised MDM / .mobileconfig)"]
    MAC["macOS (.mobileconfig)"]
    LIN["Linux (systemd-resolved DoT)"]
  end

  subgraph Local["On-Device Local Enforcement"]
    DNS["Local DNS / DoT / DoH Engine (645K+ OSS Rules)"]
    GUARD["OS Guards (App Allowlist, Channel Guard, Schedules)"]
    STATS["Privacy-Preserving Category Counters"]
    DNS --- GUARD --- STATS
  end

  API <-->|"Policy Pull & Aggregate Counters"| WIN
  API <-->|"QR Provisioning & Live Sync"| AND
  API <-->|"Signed Profiles & MDM"| IOS
  API <-->|"Profile Export"| MAC
  API <-->|"Setup Script"| LIN

  WIN --> Local
  AND --> Local
  IOS --> Local
  MAC --> Local
  LIN --> Local
```

---

## Key Capabilities

| Capability | What It Does |
| :--- | :--- |
| **Protection Profiles** | Pre-built and custom bundles (*Strict Kosher Business*, *Family Safe*, *Personal Focus*) governing blocked categories, SafeSearch, app allowlists, and custom allow/deny rules. |
| **WhatsApp Channel Guard** | Blocks WhatsApp Channels, Status feeds, and Communities on Android while keeping private chats, voice notes, and family groups intact. |
| **KosherTube Only** | Restricts YouTube access to curated, educational, and kosher-approved channels while blocking Shorts, recommendations, and algorithmic rabbit holes. |
| **Deterministic Image Policy** | Enforces SafeSearch, strict image-search blocking, and domain-level media controls without fragile client-side hacks or cloud MITM inspection. |
| **Quiet Hours & Shabbat Schedules** | Offline, on-device `ScheduleRule` windows (Bedtime, Study Focus, Shabbat & Chag) that never block emergency or always-accessible essential services. |
| **Israeli Essentials Allowlist** | Built-in zero-false-positive protection for critical Israeli banking, Kupat Holim (health funds), Gov.il, emergency services, and public transit domains. |
| **Privacy-Preserving Block Stats** | Aggregate integer counters per blocked category (`adult`, `gambling`, `malware`, `social`, `youtube`, `images`, `custom`) — strictly forbids storing allowed domains, URLs, or queries. |
| **B2B Reseller QR Wizard** | Guided one-time Provisioning Session for local phone shops and institutions to enroll Android Device Owner phones via 6-tap QR and manage wholesale Household Seats. |

---

## Honest Comparison

We believe in being transparent about both our strengths and real engineering trade-offs.

| Dimension | Shomer+ (Open-Source, On-Device) | Paid Hardware / Cloud Proxy Filters |
| :--- | :--- | :--- |
| **Cost** | **Free forever** (MIT) · Optional self-hosting or `$0/mo` cloud | `$10–$30/mo` recurring per device + hardware/setup fees |
| **Privacy & Latency** | **100% on-device** (`0.35ms` warm DNS); no traffic leaves the device | All traffic routed through vendor cloud proxies (TLS MITM) |
| **Anti-Lockout Safety** | Bind-before-lock, guaranteed teardown, 1-click Emergency Reset | Proprietary kernel drivers/VPNs can break internet on failure |
| **Hardware Lock-In** | Bring your own Windows, Android, iPhone, Mac, or Linux device | Often requires custom-flashed phones or locked routers |
| **In-Page AI Image Blurring** | **Trade-off:** Not performed (no HTTPS MITM certificate injection) | Supported via TLS interception & cloud/on-device image classifiers |
| **Deep HTTPS URL Path Filtering** | **Trade-off:** Domain, DNS, SafeSearch & OS app-level enforcement | Can inspect full HTTPS URL paths & page bodies via root CA cert |
| **Tamper Resistance** | Strong via Android Device Owner, iOS Supervised MDM & Policy Locks (PIN / Time-Delay) | Very strong on vendor-flashed proprietary firmware |

> **Bottom line:** If you require real-time AI blurring of arbitrary images inside unblocked websites via TLS MITM inspection, a cloud-proxy filter fills that niche. If you want **zero-fee, zero-latency, private, auditable, anti-lockout protection** across every device you own, Shomer+ is built for you.

---

## Quick Start (Local Dev in 3 Commands)

> **Prerequisites:** Node.js 22+, `pnpm`, and Docker Desktop.

```bash
# 1. Start local PostgreSQL 16 (port 5439 — avoids conflicts with default 5432)
docker compose up -d postgres

# 2. Install web control plane dependencies
cd apps/web && pnpm install

# 3. Run the control plane (and verify all 87 automated tests)
pnpm dev
```

Run the full test suite (unit + live PostgreSQL integration tests):

```bash
cd apps/web && pnpm test
```

> Copy `apps/web/.env.example` to `apps/web/.env.local` if you want to customize `DATABASE_URL` or auth secrets. Switching to any managed PostgreSQL (Neon, Supabase, Render, RDS) is a single-line `DATABASE_URL` change.

---

## Documentation & Governance Index

| Document | Purpose |
| :--- | :--- |
| [`GLOSSARY.md`](./GLOSSARY.md) | Canonical domain terminology (`Household`, `Reseller`, `Operator`, `Protection Profile`, `Enforcement Mode`, `Anti-Lockout Contract`) |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | Development workflow, TDD & domain-boundary lint rules, PR checklist |
| [`SECURITY.md`](./SECURITY.md) | Vulnerability disclosure policy, privacy guarantees, and Anti-Lockout invariants |
| [`docs/PROGRESS.md`](./docs/PROGRESS.md) | Implementation milestones, release status, and roadmap tracking |
| [`docs/adr/`](./docs/adr/) | 12 Architecture Decision Records (`0001`–`0012`) covering DNS safety, multi-tenancy, iOS MDM, Android Device Owner, schedules, telemetry, and governance |
| [`docs/MARKET-ANALYSIS.md`](./docs/MARKET-ANALYSIS.md) | Competitive landscape, ecosystem analysis, and strategic positioning |
| [`docs/ANDROID-DEVICE-TESTING-GUIDE.md`](./docs/ANDROID-DEVICE-TESTING-GUIDE.md) | Step-by-step Android Device Owner provisioning, hardening, and verification guide |
| [`docs/GROWTH-AND-SEO-PLAYBOOK.md`](./docs/GROWTH-AND-SEO-PLAYBOOK.md) | Bilingual community growth, SEO architecture, and distribution strategy |

<details>
<summary><strong>Browse all 12 Architecture Decision Records (0001–0012)</strong></summary>

- [`0001` — On-Device DNS with Anti-Lockout Contract](./docs/adr/0001-on-device-dns-with-anti-lockout-contract.md)
- [`0002` — Multi-Tenant B2B/B2C Hierarchy](./docs/adr/0002-multi-tenant-b2b-b2c-hierarchy.md)
- [`0003` — iOS Supervised MDM with NanoMDM](./docs/adr/0003-ios-supervised-mdm-with-nanomdm.md)
- [`0004` — Android Device Owner & Channel Guard](./docs/adr/0004-android-device-owner-and-channel-guard.md)
- [`0005` — Open-Core Hybrid Pricing Model](./docs/adr/0005-open-core-hybrid-pricing-model.md)
- [`0006` — Manual SQL Postgres Portability](./docs/adr/0006-manual-sql-postgres-portability.md)
- [`0007` — Strict TDD & Domain-Boundary Linting](./docs/adr/0007-strict-tdd-and-domain-boundary-linting.md)
- [`0008` — Quiet Hours & Shabbat Schedules](./docs/adr/0008-quiet-hours-and-shabbat-schedules.md)
- [`0009` — Android Device Owner Hardening](./docs/adr/0009-android-device-owner-hardening.md)
- [`0010` — Privacy-Preserving Block Telemetry](./docs/adr/0010-privacy-preserving-block-telemetry.md)
- [`0011` — Bilingual SEO & Structured Data](./docs/adr/0011-bilingual-seo-and-structured-data.md)
- [`0012` — Open-Source Community Governance & Site Reporting](./docs/adr/0012-open-source-community-governance-and-site-reporting.md)

</details>

---

## License

MIT — see [`LICENSE`](./LICENSE).
