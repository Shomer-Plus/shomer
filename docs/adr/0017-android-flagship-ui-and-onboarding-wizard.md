# ADR-0017: Flagship Android UI Parity, SOLID Modularity & Guided Permissions Wizard

- **Status:** Accepted
- **Date:** 2026-12-16
- **Extends:** ADR-0014, ADR-0015

## Context
`MainActivity.kt` grew to >1,200 lines mixing visual tokens, view factories, pairing UI, scattered permission banners, and VPN lifecycle. Its visual tokens drifted from the Shomer+ Web dashboard, and users could not customize their protection profile or toggle individual services (TikTok, Instagram, YouTube, SafeSearch, Google Images) from inside the Android app.

## Decision
Decompose `mobile/android/src/main/java/org/shomer/protection/` into clean SOLID modules with zero extra Gradle dependencies (preserving ~2.7 MB APK and 100% F-Droid/FOSS compatibility):
1. **`ShomerTheme.kt`:** Exact Shomer+ Web Dark/Light design tokens (`#050607`/`#111316`/`#FBFBFA`/`#10B981`/`#A3E635`) and stateless UI primitives (`SwitchCompat` toggle rows, cards, badges, buttons).
2. **`OnboardingPermissionsCard.kt`:** Guided 3-step live readiness checklist (1. Local DNS VPN, 2. Unrestricted Battery for Xiaomi/Poco/Samsung, 3. Private DNS Off check) that collapses cleanly once `3/3` checks pass.
3. **`InAppControlsCard.kt`:** Live in-app Protection Profile selector + 5 quick toggles (TikTok, Instagram, YouTube, SafeSearch, Google Images) synced 2-way via `PATCH /api/sync/policy`, cleanly read-only with Guardian Lock badge when `lockMode != "unlocked"`.

## Consequences
- Android app matches Shomer+ Web's clean aesthetic and provides joyful, self-contained device customization.
- `MainActivity.kt` becomes a thin lifecycle coordinator.
