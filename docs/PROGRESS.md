# Shomer+ B2B/B2C SaaS — Master Progress Tracker

> Methodology: **Matt Pocock Engineering Workflow** (`domain-modeling` → `to-spec` → `to-tickets` → vertical-slice `implement`).
> Every phase is documented, reviewed, and tracked here so nothing is missed.

---

## Live Baseline (Already Built & Deployed)

- **Production Web & Control Plane:** `https://shomer-plus.onrender.com` (Render Free + Neon PostgreSQL Frankfurt)
- **Public Repository:** `https://github.com/Shomer-Plus/shomer` (Branch protection on `main`, CI/CD + 10-min keep-alive active)
- **Windows Client:** `v1.0.1` (`ShomerSetup.exe`, 645K+ OSS blocklists, Anti-Lockout Contract verified, 902,464/902,464 Evals PASS)
- **Known CI Follow-up:** `Build Shomer Android APK` workflow run `#49276048615` failed after enabling `android.useAndroidX=true` — queued for investigation in Phase 4.

---

## Roadmap Phases

### Part 1 — Domain Model, ADRs & Strict Quality Gates
**Status:** `Done` (All 7 ADRs accepted; TDD rules & ESLint domain boundaries enforced and verified)

| Deliverable | File | Status |
|---|---|---|
| Canonical Domain Glossary | [`GLOSSARY.md`](../GLOSSARY.md) | Done |
| Master Progress Tracker | [`docs/PROGRESS.md`](./PROGRESS.md) | Done |
| TDD & Domain Architecture Rules | [`.agents/rules/tdd-and-domain-architecture.md`](../.agents/rules/tdd-and-domain-architecture.md) | Done |
| Strict ESLint Domain Boundaries | [`apps/web/eslint.config.mjs`](../apps/web/eslint.config.mjs) | Done |
| ADR-0001: On-Device DNS + Anti-Lockout Contract | [`0001-on-device-dns-with-anti-lockout-contract.md`](./adr/0001-on-device-dns-with-anti-lockout-contract.md) | Accepted |
| ADR-0002: Multi-Tenant B2B/B2C Hierarchy | [`0002-multi-tenant-b2b-b2c-hierarchy.md`](./adr/0002-multi-tenant-b2b-b2c-hierarchy.md) | Accepted |
| ADR-0003: iOS Supervised Mode + NanoMDM | [`0003-ios-supervised-mdm-with-nanomdm.md`](./adr/0003-ios-supervised-mdm-with-nanomdm.md) | Accepted |
| ADR-0004: Android Device Owner + Channel Guard | [`0004-android-device-owner-and-channel-guard.md`](./adr/0004-android-device-owner-and-channel-guard.md) | Accepted |
| ADR-0005: Open-Core Hybrid Pricing Model | [`0005-open-core-hybrid-pricing-model.md`](./adr/0005-open-core-hybrid-pricing-model.md) | Accepted |
| ADR-0006: Manual SQL & Single `DATABASE_URL` Seam | [`0006-manual-sql-postgres-portability.md`](./adr/0006-manual-sql-postgres-portability.md) | Accepted |
| ADR-0007: Strict TDD & Domain Boundary Linting | [`0007-strict-tdd-and-domain-boundary-linting.md`](./adr/0007-strict-tdd-and-domain-boundary-linting.md) | Accepted |

---

### Part 2 — B2B/B2C SaaS Product & Technical Spec (`to-spec`)
**Status:** `Done`

- [x] [`docs/specs/b2b-saas-spec.md`](./specs/b2b-saas-spec.md) — Problem Statement, Solution, 20 User Stories (Kosher Business User, iPhone Parent, B2B Reseller, Windows Safety, Billing/Super-Admin), Implementation Decisions, Testing Seams, Out of Scope.

---

### Part 3 — Tracer-Bullet Vertical-Slice Tickets (`to-tickets`)
**Status:** `Done` (Published to GitHub Issues on `Shomer-Plus/shomer` with dependency edges & TDD seams)

| Issue | Slice | Status | Blocked By |
|---|---|---|---|
| [#1](https://github.com/Shomer-Plus/shomer/issues/1) | Slice 0: Fix Android APK CI build (Gradle/AndroidX) | `ready-for-agent` | — |
| [#2](https://github.com/Shomer-Plus/shomer/issues/2) | Slice 1: Kosher Business Protection Profiles (Google No-Images & Curated App Allowlist) | `ready-for-agent` | — |
| [#3](https://github.com/Shomer-Plus/shomer/issues/3) | Slice 2: Multi-Tenant B2B/B2C Hierarchy & Reseller Portal Foundation (ADR-0002) | `ready-for-agent` | — |
| [#4](https://github.com/Shomer-Plus/shomer/issues/4) | Slice 3: Guided Provisioning Sessions & Customer Handoff Flow | `pending` | `#2`, `#3` |
| [#5](https://github.com/Shomer-Plus/shomer/issues/5) | Slice 4: Android Device Owner Mode, QR Provisioner & Remote ChannelGuardService (ADR-0004) | `pending` | `#1`, `#2`, `#4` |
| [#7](https://github.com/Shomer-Plus/shomer/issues/7) | Slice 5: iOS Supervised Mode Payload Builder & NanoMDM Bridge (ADR-0003) | `pending` | `#2`, `#4` |
| [#6](https://github.com/Shomer-Plus/shomer/issues/6) | Slice 6: Seat Billing, Grace-Period State Machine & Never-Drop-Protection Invariant (ADR-0005) | `pending` | `#3` |

---

### Part 4 — Slice-by-Slice Execution & Verification
**Status:** `Completed (7/7 Slices Delivered via Red → Green TDD)`

- [x] Foundation PR ([#8](https://github.com/Shomer-Plus/shomer/pull/8)) — Merged to `main` (CI GREEN)
- [x] Execute `#1` — Fix Android APK CI build ([#9](https://github.com/Shomer-Plus/shomer/pull/9)) — Merged to `main` (`Build Shomer Android APK` GREEN!)
- [x] Execute `#2` — Slice 1: Kosher Business Protection Profiles ([#11](https://github.com/Shomer-Plus/shomer/pull/11)) — Merged to `main`
- [x] Execute `#3` — Slice 2: Multi-Tenant B2B/B2C Hierarchy & Reseller Portal ([#12](https://github.com/Shomer-Plus/shomer/pull/12)) — Merged to `main`
- [x] Execute `#4` — Slice 3: Guided Provisioning Sessions & Customer Handoff ([#13](https://github.com/Shomer-Plus/shomer/pull/13)) — Merged to `main`
- [x] Execute `#5` — Slice 4: Android Device Owner Mode, QR Provisioner & Remote ChannelGuardService ([#14](https://github.com/Shomer-Plus/shomer/pull/14)) — Merged to `main`
- [x] Execute `#7` — Slice 5: iOS Supervised Mode & NanoMDM Bridge ([#15](https://github.com/Shomer-Plus/shomer/pull/15)) — Merged to `main`
- [x] Execute `#6` — Slice 6: Seat Billing & Never-Drop-Protection Invariant (Red → Green TDD, `lib/domain/seat-billing.ts`, `subscriptions` table, `ManualInvoiceAdapter`)


---

### Part 5 — Competitive Parity & Full-Control Milestone (`v0.1.0` Track)
**Status:** `Completed (3/3 Delivered via Red → Green TDD)`

| ADR / Issue | Capability | Status |
|---|---|---|
| ADR-0008 / [#35](https://github.com/Shomer-Plus/shomer/issues/35) | Quiet Hours, Study Focus & Shabbat Schedules (`lib/domain/schedules.ts`) | `Done (PR #39)` |
| ADR-0009 / [#36](https://github.com/Shomer-Plus/shomer/issues/36) | Hermetic Android Device Owner Hardening & 0-Click Private DNS (`DeviceOwnerHardening.kt`) | `Done (PR #40)` |
| ADR-0010 / [#37](https://github.com/Shomer-Plus/shomer/issues/37) | Privacy-Preserving Aggregate Block Stats (`lib/domain/block-stats.ts`) | `Done (PR #41)` |

---

### Part 6 — Bilingual SEO, Open-Source Governance & Organic Growth (`v0.2.0` Track)
**Status:** `In Progress (Issues #42 & #43)`

| ADR / Issue | Capability | Status |
|---|---|---|
| ADR-0011 / [#42](https://github.com/Shomer-Plus/shomer/issues/42) | Bilingual (Hebrew & English) SEO, Structured Data (`lib/domain/seo.ts`), Dynamic OpenGraph Card, Sitemap & `/guide` FAQ | `In Progress` |
| ADR-0012 / [#43](https://github.com/Shomer-Plus/shomer/issues/43) | Open-Source Community Governance (`CONTRIBUTING.md`, `SECURITY.md`), Issue/Site-Report Templates & Growth/SEO Playbook (`docs/GROWTH-AND-SEO-PLAYBOOK.md`) | `Done` |

