# ADR-0028: 1-Tap Protection License (CA) Onboarding, Pre-Render AI Mode Stripping & Google App Pinning Guard

- **Status:** Accepted
- **Date:** 2026-12-16
- **Extends:** ADR-0025 (Pre-Render HTML Sanitizer), ADR-0026 (Embedded Local CA & Filtering Proxy), ADR-0027 (Offline App & Store Lock)

---

## Context

On standard (non-Device-Owner) Android devices, Android strictly forbids silent CA installation. Because the Protection License (CA) install step was removed from the main screen in `v0.9.3`, `LocalCaManager.isInstalledInAndroidTrustStore()` returned `false`, causing `LocalFilteringProxy` to bypass `handleLocalWebMitm` and fall back to raw TCP passthrough. As a result, Chrome rendered full HTTPS pages (including Google AI Mode / AI Overview, Images, and Sponsored results) and only `ChannelGuardService` (AccessibilityService) could react *after* rendering — producing visible delay and flash.

Furthermore, the native **Google App** (`com.google.android.googlequicksearchbox`) enforces TLS Certificate Pinning, preventing any local proxy from stripping its AI Mode, Images, or Sponsored tabs before rendering.

---

## Decision

1. **1-Tap Protection License (CA) Onboarding Step (No USB Cable Required):**
   - Integrate `caInstalled` as Step 4 of `OnboardingPermissionsCard` (and in `MainActivity.kt`'s guided CTA when missing), launching `KeyChain.createInstallIntent()` with `EXTRA_CERTIFICATE` and `EXTRA_NAME = "Shomer+ Protection License"`, while also exporting `ShomerProtectionLicense.crt` to `Downloads/` via `MediaStore` on Android 10+ for OEM Settings fallback.
   - Once `isInstalledInAndroidTrustStore()` is `true`, the onboarding card collapses/disappears completely so the main screen stays ultra-clean.

2. **Pre-Render AI Mode / AI Overview & Tab Stripping (`HtmlDomSanitizer.kt`):**
   - Add balanced HTML stripping (`AI_CONTAINER_OPEN_RE`) for Google AI Overview / AI Mode containers (`data-attrid*="ai"`, `data-ai-overview`, `data-mcpr`, `aria-label*="AI Mode"` / `"מצב AI"` / `"סקירה של AI"`).
   - Expand pre-render CSS selectors to hide `a[href*="udm=50"]` and its parent tab wrapper before 1 pixel paints.
   - Inject CSP-nonce-aware `buildDynamicDomCleanerJs(config)` into `<head>` so dynamically JS-hydrated AI cards, Sponsored results, and blocked tabs are removed instantaneously.

3. **Block Certificate-Pinned `Google App` on `strict` & `kosher` Levels:**
   - Include `com.google.android.googlequicksearchbox` in `resolveBlockedAndroidPackages()` (web domain) and `AppGuardMatcher.OFFLINE_STRICT_AND_KOSHER_PACKAGES` (Android offline fallback) on `strict`/`kosher` levels, directing users to search in pre-render-filtered Chrome.

---

## Consequences

- **Positive:** Standard Android users get true **zero-flash, pre-render** removal of Google AI Mode, Images, Videos, and Sponsored results inside normal Chrome with zero USB cable and zero paid cloud proxy.
- **Trade-off:** Requires one 5-second user confirmation in Android's system certificate dialog during initial setup (an immutable Android OS security requirement on non-Device-Owner phones, identical to Internet Rimon's "Protection License" step).
