# Shomer+ TDD, Domain Separation & Strict Lint Rules

These rules govern every code change in `content-protection` (modeled on Matt Pocock's `domain-modeling`, `codebase-design`, and `tdd` disciplines).

## 1. Ubiquitous Domain Language
- Always read `GLOSSARY.md` before naming new types, tables, routes, UI copy, or tests.
- Never use `_Avoid_` synonyms (e.g., use `Household`, `Reseller`, `Operator`, `Device`, `Seat`, `Protection Profile`, `Enforcement Mode`, `Policy Lock`, `Provisioning Session`).
- Respect all accepted ADRs in `docs/adr/`.

## 2. Strict Domain Separation (Enforced by ESLint)
The control plane (`apps/web`) is strictly layered into four zones:
1. **Pure Domain (`lib/domain/**`):** Pure TypeScript business rules, policy validation, seat math, profile presets, and state transitions. **Forbidden:** `pg`, `next/*`, `react`, `@/lib/server/db`, filesystem, or network I/O.
2. **Persistence & Adapters (`lib/server/**`):** PostgreSQL adapters (`pg`), session signing, rate limiting, external billing/MDM adapters. All SQL lives here behind narrow module interfaces.
3. **HTTP Transport (`app/api/**`):** Parses requests, checks auth/rate-limits, delegates to `lib/server/*` service seams, and formats responses. **Forbidden:** importing `pg`, `@/lib/server/db`, or concrete DB implementations directly.
4. **UI Presentation (`components/**`, `app/**/page.tsx`):** React views and client state. **Forbidden:** importing `@/lib/server/**` runtime code or `pg`.

## 3. Vertical-Slice TDD Rules (Red → Green → Review)
- **Red before green:** Write one failing behavioral test at the highest clean public seam *before* writing production code.
- **One vertical slice at a time:** Never do horizontal slicing (do not write 30 speculative tests before implementing anything). One tracer-bullet slice = schema + domain + service seam + HTTP/UI + passing tests.
- **Test behavior, never internals:**
  - Tests must survive internal refactors without changing.
  - Never mock internal collaborators or assert on private helpers.
  - Never write tautological assertions (expected values must come from the spec / known-good literals, not recomputed with the same formula as the code under test).
- **Pre-agreed seams:** Every spec and ticket must explicitly list the public seam(s) under test before implementation starts.

## 4. Zero-Escape Quality Gates
Every PR / slice must pass all four checks with **0 errors**:
1. `pnpm typecheck` (`tsc --noEmit` with strict mode)
2. `pnpm lint` (strict ESLint + domain boundary rules; no `any`, no unused vars, no `eval`, strict `===`)
3. `pnpm test` (Vitest against real Docker PostgreSQL on port `5439`)
4. `pnpm build` (Next.js production build)
