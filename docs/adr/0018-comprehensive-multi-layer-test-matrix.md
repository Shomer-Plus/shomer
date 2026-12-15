# ADR-0018: Comprehensive Multi-Layer Security & QA Verification Matrix (300+ Tests)

- **Status:** Accepted
- **Date:** 2026-12-16
- **Extends:** ADR-0007

## Context
A content-protection network engine guarding children and families cannot rely on ~90 basic unit tests. DNS wire parsers, IPv6 checksums, schedule wrap-arounds, lock-mode anti-loosening rules, Windows DNS packet handling, and responsive multi-route dashboards require deep, adversarial test coverage across every runtime.

## Decision
Standardize a 4-pillar automated verification matrix:
1. **DNS Wire & Network Fuzzing:** `apps/web/tests/doh-wire-fuzz.test.ts` (45+ tests) + `mobile/android/src/test/.../DnsPacketProcessorTest.kt` (40+ IPv4/IPv6/RFC 8200/TTL/EDNS0 tests).
2. **Exhaustive Policy & 168-Hour Schedule Matrix:** `policy-matrix.test.ts` (60+ tests) + `schedules-exhaustive.test.ts` (45+ tests sweeping all 168 hours of the week and 336 half-hours of Shabbat) + `services-catalog.test.ts`.
3. **Windows `.NET` xUnit Suite (`core/windows-desktop.Tests/`):** 40+ unit & loopback (port `15353+` only, host-safe) tests covering `DnsEngine` packet parsing, SafeSearch A/AAAA/HTTPS, policy matching, and emergency allowlist invariants.
4. **Live Playwright E2E Suite:** End-to-end Desktop (`1440×900`) & Mobile (`390×844`) verification of real auth, device pairing, 5 `/dashboard/*` routes, Recharts SVG rendering, zero horizontal overflow, and zero console errors.

## Consequences
- Over 300 automated tests run across TypeScript/Vitest, Kotlin/JUnit, C#/xUnit, and Playwright, catching regressions before any release reaches families.
