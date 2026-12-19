# ADR-0034: Clean Architecture, Dedicated `types/` Layer & Mathematical Lint Boundaries

- **Status:** Accepted
- **Date:** 2026-12-19
- **Context:** As Shomer+ scales across Next.js (Control Plane & DoH), Android (Kotlin VPN/Proxy/TFLite), and Windows (.NET 8 DNS/Firewall), we need mathematically enforced architectural guardrails (ESLint + TypeScript strict mode) to prevent monolithic files, leaking server code into UI components, or mixing shared data contracts into implementation modules.

## Decision
1. **Dedicated `apps/web/types/` Layer (Domain Boundary 4):**
   - Shared TypeScript interfaces, union types, and wire contracts live in `apps/web/types/` (`dns.ts`, `blocklist.ts`, `canvas.ts`, `index.ts`).
   - Enforced by ESLint (`no-restricted-imports`): `types/**` may NEVER import runtime frameworks (`react`, `next`, `pg`, `@/lib/server/*`, `@/components/*`, `@/app/*`).
   - Domain modules in `lib/domain/` import with `import type { ... } from "@/types/..."` and re-export where helpful for ergonomic public seams.
2. **Mathematical File-Size & Complexity Guardrails:**
   - `types/**`: `max-lines` warning at 250 lines (`skipBlankLines`, `skipComments`).
   - `lib/domain/**`: `max-lines` warning at 350 lines (`skipBlankLines`, `skipComments`) to encourage deep, cohesive modules (Matt Pocock `setup-ts-deep-modules` & Vercel `vercel-react-best-practices`).
   - Strict `@typescript-eslint/no-explicit-any: "error"`, `@typescript-eslint/consistent-type-imports: "error"`, `eqeqeq: "error"`, and `no-eval: "error"` across the entire codebase.
3. **Quantified Mission Progress Rubric (Included in Every PR):**
   Every PR reports concrete verification proof AND our transparent percentage toward the ultimate goal (**100% Protection for Every Child at Home**):
   - Core Web Control Plane, Postgres Portability & Auth: **15%**
   - Multi-Layer DNS Filtering & Community Blocklist Compiler (1M+ domains): **20%**
   - NextDNS Cybersecurity Parity (CNAME Uncloaking, Rebinding, IDN, QUIC/DoT Anti-Bypass): **15%**
   - Android Pre-Render Zero-Flash DOM Sanitizer + App/Store/Channel Guard + Device Owner QR: **20%**
   - On-Device Offline AI NSFW Vision Guard (TFLite, ₪0 cloud): **15%**
   - Cross-Platform Windows Anti-Lockout + iOS DoH + Honest Onboarding & Zero-Jank UI: **15%**

## Consequences
- Every architectural invariant is verified mathematically on every commit and PR by ESLint + `tsc --noEmit` + Vitest.
