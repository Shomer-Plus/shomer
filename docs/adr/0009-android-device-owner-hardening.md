# ADR-0009: Hermetic Android Device Owner Hardening

- **Status:** Accepted
- **Date:** 2026-12-15
- **Related Issue:** #9

## Context
Competing kosher/business Android solutions (Hadran, Askan) prevent tech-savvy users from bypassing filtering via Safe Mode, secondary Android user profiles, manual Private DNS disablement, or sideloaded APKs. Previously, Shomer+ Android required manual Private DNS configuration and did not enforce the full `DevicePolicyManager` anti-bypass suite.

## Decision
1. **Dedicated Hardening Controller (`mobile/android/src/main/java/org/shomer/android/DeviceOwnerHardening.kt`):**
   - When `DevicePolicyManager.isDeviceOwnerApp(packageName)` is `true`:
     - Automatically configure encrypted DNS in **0 clicks** via `setGlobalPrivateDnsModeSpecifiedHost(admin, "family.cloudflare-dns.com")` (Android 10+ / API 29+).
     - Enforce core anti-bypass user restrictions:
       - `UserManager.DISALLOW_CONFIG_PRIVATE_DNS` (prevents disabling Private DNS)
       - `UserManager.DISALLOW_SAFE_BOOT` (prevents Safe Mode bypass)
       - `UserManager.DISALLOW_ADD_USER` (prevents secondary user bypass)
       - `UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES` (prevents sideloaded bypass browsers/VPNs)
     - Optionally enforce `UserManager.DISALLOW_FACTORY_RESET` when `lockMode != "unlocked"` and `!allowRemoteUninstall`.
2. **Guaranteed Teardown (Anti-Lockout Contract):**
   - `clearHardening(context)` cleanly removes every user restriction and resets Private DNS mode back to opportunistic/automatic on authorized Disconnect / Emergency Reset.
3. **Pure Web Domain Contract (`apps/web/lib/domain/android-hardening.ts`):**
   - Derives the exact `AndroidHardeningSpec` deterministically from `DevicePolicy` and exposes it in `/api/sync/policy`.

## Consequences
- Non-technical users on Device Owner phones get zero-click Private DNS setup and Hadran-grade tamper resistance at 0 ₪, while preserving Play Integrity (banking apps & Bit continue working).
