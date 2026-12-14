---
status: accepted
---

# Manual Parameterized SQL Behind a Single `DATABASE_URL` Seam

The Shomer+ web control plane talks to PostgreSQL directly via `pg` (`node-postgres`) with parameterized SQL and explicit schema initialization behind a single `DATABASE_URL` environment variable, rather than adopting an ORM (Prisma, Drizzle) or a vendor-specific BaaS SDK (Supabase, Firebase).

## Considered Options

- **Prisma / Drizzle ORM:** Generates typed queries and migrations, but adds build-time codegen steps (which previously complicated Docker/Render builds) and can obscure row-level locking (`SELECT ... FOR UPDATE`) needed for atomic Policy Lock and Seat allocation checks.
- **Vendor BaaS (Supabase / Firebase):** Fast auth/DB prototyping, but introduces vendor lock-in and violates our requirement to move between local Docker Postgres, Neon, and any self-hosted Postgres with a single `DATABASE_URL` change.
- **Parameterized `pg` SQL behind `PostgresHouseholdService` (Chosen):** Zero vendor lock-in, explicit transactional locking (`FOR UPDATE`), instant local Docker testing on port `5439`, and 1-line migration to Neon or any managed Postgres.

## Consequences

- **Schema evolution discipline:** As B2B tables (`resellers`, `operators`, `provisioning_sessions`, `subscriptions`) are added, schema migrations must remain idempotent (`CREATE TABLE IF NOT EXISTS` / versioned SQL migration runner) and verified against a real Docker Postgres instance in CI.
- **All SQL stays inside the persistence module:** Route handlers never import `pg` or write SQL directly; they call the persistence module's interface so tests and callers share one clean seam.
