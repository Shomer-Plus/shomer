# ADR-0019: Progressive In-App Android Updates, Mandatory Update Gate & Dashboard PWA

## Status
Accepted (2026-12-16)

## Context
Users installing Shomer+ directly via signed GitHub Release APKs (`$0` / Open Source) should never have to manually hunt down new APK files in a browser or perform destructive uninstall/reinstall cycles. Likewise, parents managing devices from mobile browsers benefit from an installable standalone Dashboard experience (PWA).

## Decision
1. **Control-Plane Version Manifest (`/api/version` + `lib/domain/app-updates.ts`):**
   - Expose `android.latestVersionCode`, `android.minRequiredVersionCode`, `android.latestVersionName`, flavor-specific APK URLs (`standardApkUrl` / `enterpriseApkUrl`), and bilingual release notes (`releaseNotesHe` / `releaseNotesEn`).
   - Preserve 100% backwards compatibility with all existing `/api/version` fields.
2. **Android In-App Progressive & Mandatory Updater (`v0.2.0`, `versionCode = 11`):**
   - Extract pure SOLID `AppUpdateEvaluator.kt` (unit-tested via JUnit) deciding `UP_TO_DATE`, `OPTIONAL_UPDATE`, or `MANDATORY_UPDATE`.
   - Show a non-intrusive `InAppUpdateCard` banner + once-per-version Android notification for optional updates, and a clear non-dismissible update card for mandatory security updates (keeping the active VPN running in the background while updating).
   - Download the signed APK to `cacheDir/updates/` and launch Android's native in-place package update dialog via `FileProvider` (`REQUEST_INSTALL_PACKAGES`). Existing `ShomerBootReceiver` (`MY_PACKAGE_REPLACED`) automatically resumes protection after update.
3. **Web Dashboard PWA (`app/manifest.ts` + `app/layout.tsx`):**
   - Serve a valid W3C Web App Manifest (`start_url: "/dashboard"`, `display: "standalone"`, RTL Hebrew metadata) and `appleWebApp` metadata for 1-tap Home Screen installation.

## Consequences
- Every future release from `v0.2.0` onward updates seamlessly in-place inside the app with zero data loss and zero manual browser downloads.
- Zero external paid services (`$0`) and zero extra Android Gradle dependencies.
