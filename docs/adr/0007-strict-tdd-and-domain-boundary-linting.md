---
status: accepted
---

# Strict TDD, Domain Boundary Linting, and Zero-Escape Quality Gates

All new B2B/B2C capabilities in Shomer+ follow a strict vertical-slice TDD loop (Red → Green → Review) paired with ESLint-enforced architectural boundaries so UI components, HTTP route handlers, pure domain modules, and PostgreSQL persistence cannot bleed into one another.

## Considered Options

- **Informal guidelines in docs only:** Easy to adopt, but AI agents and contributors inevitably leak `pg` queries into API routes or server modules into React components under deadline pressure.
- **Heavy framework/monorepo boundary plugins (Nx, eslint-plugin-boundaries):** Powerful, but adds dependency bloat and config complexity for a single Next.js control plane.
- **Native ESLint `no-restricted-imports` + strict TypeScript/TDD rules in `AGENTS.md` (Chosen):** Zero extra dependencies, runs in sub-second CI (`pnpm lint` + `pnpm typecheck` + `pnpm test`), and enforces exact architectural seams at compile/lint time.

## Consequences

- **Domain separation is enforced by the linter:**
  - `components/**` cannot import `@/lib/server/**` (except pure types) or `pg`.
  - `app/api/**` cannot import `pg`, `@/lib/server/db`, or `@/lib/server/postgres-household-service` directly—routes must call the domain/service seam.
  - `lib/domain/**` (pure domain logic) cannot import `pg`, `next/*`, `react`, or `@/lib/server/db`.
- **TDD seam discipline:** Every feature slice starts with a failing behavioral test at an agreed public seam (never testing internal helpers or mocking internal collaborators), followed by the minimal implementation to turn it green.
