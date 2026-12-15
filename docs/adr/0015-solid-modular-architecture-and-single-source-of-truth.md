# ADR-0015: Clean Architecture, SOLID Modularity & Single Source of Truth

- **Status:** Accepted
- **Date:** 2026-12-15
- **Extends:** ADR-0007

## Context
Rapid feature iteration introduced architectural drift and SRP violations:
1. `protection-profiles.ts` mixed preset-derived domains (`STANDARD_YOUTUBE_DOMAINS`, `GOOGLE_NO_IMAGES_DOMAINS`) into `customBlocklist`, causing user custom domains to be overwritten and Google Images to stay permanently blocked when toggled off.
2. `effective-blocklist.ts` (Web), `DnsEngine.cs` (Windows), and `ios-profile-builder.ts` (iOS) maintained separate hardcoded domain tables that drifted out of sync.
3. Monolithic UI files (`apps/web/components/dashboard/device-editor.tsx` at ~1,970 lines, `mobile/android/.../MainActivity.kt` at ~1,100 lines) violated Single Responsibility Principle (SRP).

## Decision
1. **Strict Separation of Profile Policy vs. User Overrides:** `protection-profiles.ts` NEVER injects preset domains into `customBlocklist`. `deriveEffectiveDnsFilter()` (`lib/domain/effective-blocklist.ts`) is the **sole Single Source of Truth** that merges `level`, `enabledCategories`, `blockGoogleImages`, `schedules`, `customBlocklist`, `customAllowlist`, and `SHOMER_ALWAYS_ACCESSIBLE_DOMAINS`.
2. **All Clients Consume `effectiveDnsFilter`:** Android, Windows, and Linux clients consume the server-derived `effectiveDnsFilter` payload rather than duplicating category tables.
3. **Incremental SOLID Decomposition (Tracked via GitHub Issues):**
   - Extract cohesive sub-modules from `device-editor.tsx` (`ProtectionTab`, `AppsTab`, `DomainsTab`, `LockTab`) and `MainActivity.kt` (`ShomerTheme`, `PairingView`, `DashboardView`).
   - Enforce pure-domain boundaries via ESLint (Web) and pure-Kotlin unit-testable domain objects (`DnsPacketProcessor`, `ChannelGuardMatcher`) on Android.

## Consequences
- Toggling `blockGoogleImages` or `allowKosherTube` never corrupts user custom lists.
- External open-source contributors can onboard onto small, well-tested, SOLID modules with clear ADRs and GitHub Issues.
