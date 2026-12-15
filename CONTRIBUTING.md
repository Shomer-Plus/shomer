# Contributing to Shomer+

Welcome to **Shomer+** (`Shomer-Plus/shomer`)! Thank you for helping build free, open-source, anti-lockout content protection for Households, families, and B2B Resellers around the world.

Whether you are fixing a false-positive block on a local bank, adding a unit test, improving Hebrew/English UX, or hardening native clients on Windows, Android, iOS, macOS, or Linux — every contribution matters.

---

## תקציר בעברית (Hebrew Summary)

ברוכים הבאים לקהילת הקוד הפתוח של **+Shomer**!
הפרויקט חינמי לחלוטין (רישיון MIT) ופתוח לתרומות קוד, דיווחי באגים, תיקוני רשימות חסימה (אתרים שנחסמו בטעות או אתרים מזיקים שיש לחסום) ותרגומים.

- **הרצה מקומית:** הריצו `docker compose up -d postgres`, העתיקו `apps/web/.env.example` ל-`apps/web/.env.local`, והריצו `pnpm install && pnpm dev` מתוך `apps/web`.
- **שיטת פיתוח (TDD):** עובדים בפרוסות אנכיות (Vertical Slices) — קודם בדיקה נכשלת (Red), אחר כך מימוש מינימלי שעובר (Green), ואז ניקוי קוד.
- **בטיחות מערכת:** לעולם אין להריץ שינויי DNS, חומת אש או רג'יסטרי על מערכת ההפעלה המקומית — כל בדיקות הרשת והדאטהבייס רצות אך ורק בתוך Docker.
- **4 שערי איכות חובה לפני PR:** כל שינוי חייב לעבור עם 0 שגיאות את `pnpm typecheck`, `pnpm lint`, `pnpm test` ו-`pnpm build`.

---

## Ways to Contribute

- **Report a site (30 seconds):** Found an Israeli bank, government service, or legitimate site blocked by mistake — or a harmful site that slipped through? Open a [Site Report](.github/ISSUE_TEMPLATE/site_report.md).
- **Report a bug:** Found an issue on Windows, Android, iOS, macOS, Linux, or the Web Control Plane? Open a [Bug Report](.github/ISSUE_TEMPLATE/bug_report.md).
- **Contribute code & docs:** Pick an open issue, follow our TDD and domain-boundary rules below, and open a Pull Request against `main`.

---

## Local Development Setup

### Prerequisites

- **Node.js 22+** and **pnpm** (`pnpm@11+`)
- **Docker Desktop** (for isolated PostgreSQL 16 and network E2E tests)
- Optional (for native clients): `.NET 8 SDK` (Windows desktop) or Android Studio / JDK 17 (Android app)

### 1. Start Local PostgreSQL via Docker

Shomer+ stores all control-plane state in PostgreSQL behind a single `DATABASE_URL` environment variable. Local development uses `postgres:16-alpine` on port `5439` (so it never collides with a host Postgres on `5432`):

```bash
docker compose up -d postgres
```

### 2. Configure Environment & Run the Web Control Plane

```bash
cp apps/web/.env.example apps/web/.env.local
cd apps/web
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

### 3. Critical Host-Safety Policy

> **NEVER test system-level DNS, firewall, registry, or installer changes on your host OS.**
> - Do not run `ShomerSetup.exe` or `Shomer.exe` system-lock mode on your development machine.
> - All database, DNS, and network-isolation E2E tests **must** run inside isolated Docker containers (`node infra/test-env/run-docker-e2e.mjs`) and clean up after themselves.

---

## Architecture & Domain Rules

Before writing code, please read:

- [`GLOSSARY.md`](./GLOSSARY.md) — Canonical domain terms (`Household`, `Reseller`, `Operator`, `Device`, `Seat`, `Protection Profile`, `Enforcement Mode`, `Policy Lock`, `Provisioning Session`, `Anti-Lockout Contract`, `PrivacyBlockStats`). Avoid `_Avoid_` synonyms in code, APIs, and docs.
- [`docs/adr/`](./docs/adr/) — Accepted Architecture Decision Records.
- [`.agents/rules/tdd-and-domain-architecture.md`](./.agents/rules/tdd-and-domain-architecture.md) — Full engineering ruleset.

### ESLint-Enforced Domain Boundaries (`apps/web`)

Our ESLint configuration (`apps/web/eslint.config.mjs`) strictly enforces a four-layer architecture:

| Layer | Path | Rules |
| :--- | :--- | :--- |
| **Pure Domain** | `apps/web/lib/domain/**` | Pure TypeScript business rules, validation, state transitions, and presets. **Forbidden:** `pg`, `next/*`, `react`, `@/lib/server/db`, filesystem, or network I/O. |
| **Persistence & Adapters** | `apps/web/lib/server/**` | PostgreSQL adapters (`pg`), session signing, rate limiting, and external integrations behind narrow interfaces. |
| **HTTP Transport** | `apps/web/app/api/**` | Request parsing, auth/rate-limit checks, and response formatting. Must call `lib/server/*` service seams only — **forbidden** from importing `pg` or `@/lib/server/db` directly. |
| **UI Presentation** | `apps/web/components/**`, `apps/web/app/**/page.tsx` | React views and client state. **Forbidden** from importing `@/lib/server/**` runtime code or `pg`. |

---

## Matt Pocock Vertical-Slice TDD Workflow

We follow the **Matt Pocock Engineering Workflow** (`domain-modeling` → `to-spec` → `to-tickets` → vertical-slice `implement`):

1. **Red before Green:** Write one failing behavioral test at the highest clean public seam *before* writing production code.
2. **One vertical slice at a time:** Deliver one complete tracer-bullet slice (schema + pure domain + service seam + API/UI + passing tests) rather than horizontal layers of untested scaffolding.
3. **Test behavior, never internals:**
   - Tests must survive internal refactors without changing.
   - Do not mock internal collaborators or unit-test private helpers.
   - Avoid tautological assertions — derive expected values from specifications and known-good literals.
4. **Real Postgres for integration tests:** Control-plane integration tests run against the real Docker PostgreSQL instance (`docker compose up -d postgres`), not mocked SQL drivers.

---

## Mandatory Quality Gates (Zero-Escape Policy)

Every Pull Request targeting `main` must pass all **four mandatory quality gates** inside `apps/web` with **0 errors**:

```bash
cd apps/web
pnpm typecheck   # Strict TypeScript check (tsc --noEmit)
pnpm lint        # Strict ESLint + domain boundary enforcement
pnpm test        # Vitest unit & live Docker PostgreSQL integration tests
pnpm build       # Production Next.js build verification
```

If you modify blocklists or DNS filtering logic, also verify:

```bash
node infra/evals/run-100k-evals.mjs      # 900K+ recall & 0% false-positive suite
node infra/test-env/run-docker-e2e.mjs   # Isolated Docker DNS E2E test
```

---

## Pull Request Checklist

- [ ] Branch created from up-to-date `main` with a focused, vertical-slice change.
- [ ] Terminology matches [`GLOSSARY.md`](./GLOSSARY.md) and respects accepted ADRs in [`docs/adr/`](./docs/adr/).
- [ ] Behavioral tests added (Red → Green TDD) at public seams.
- [ ] All 4 quality gates pass with 0 errors (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`).
- [ ] No secrets, `.env.local` files, or host-OS network modifications included.

Thank you for helping keep the internet safe, private, and free for everyone!
