# ADR-0030: Production Database Hygiene & E2E Test Isolation

- **Status:** Proposed
- **Date:** 2026-12-19
- **Context:** During rapid Android/Web E2E verification, synthetic QA accounts (`qa_overnight_*`, `doh-proof-*`, `qa-final-*`, `pixel-*`, `showcase-dns-*`, `fleet-e2e-*`, etc.) were created against the production Neon PostgreSQL database. Before inviting real families to use Shomer+, the production database must contain strictly real user accounts, and CI/CD or E2E runs must never pollute production state again.

## Decision
1. **One-Time Safe Neon Production Cleanup:**
   - Provide an audited, transaction-wrapped SQL cleanup script that deletes ONLY known synthetic QA email patterns (`%@shomer-test.local`, `%@shomer.test`, `qa_%@shomer.app`, `pixel-%@shomer.app`, `he-android-%@shomer.app`, `android-proof-%@shomer.app`, `cohen-%@shomer.app`) and strictly preserves all real human accounts (e.g., `eliyahutrab@gmail.com`) and the canonical `demo@shomer.app` showcase account.
2. **Strict E2E Environment Isolation:**
   - All automated CI tests (`ci.yml`) continue running exclusively against ephemeral Docker `postgres:16-alpine` containers.
   - Any live smoke test or Android Cloud Emulator walkthrough MUST either:
     - Target a dedicated staging database / ephemeral preview branch (Neon Branching), OR
     - Authenticate with a dedicated self-cleaning test harness that deletes its created test user/devices in a guaranteed `finally` block.
3. **Real User Telemetry & Transparency:**
   - Never fabricate or inflate user counts or device metrics. Expose real, privacy-preserving aggregate health and open-source documentation so users know exactly how Shomer+ protects them.

## Consequences
- Production Neon database stays clean, auditable, and trustworthy for real households.
- Zero risk of deleting real user accounts during future QA runs.
