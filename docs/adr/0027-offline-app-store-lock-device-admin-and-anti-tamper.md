# ADR-0027: Offline App & Play Store Lock, Device Admin Uninstall Protection & Zero-Lockout Settings Anti-Tamper

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue:** [#119](https://github.com/Shomer-Plus/shomer/issues/119)
- **Supersedes / Extends:** ADR-0022 (App-Level Blocking), ADR-0025 (Universal Pre-Render Filtering)

---

## Context

Users reported three real-world enforcement gaps on Android devices:

1. **Offline App Opening:** When a device goes offline (airplane mode / Wi-Fi off) before a policy sync completes or with cached app content, blocked apps (e.g., YouTube) could still open if `blockedAppPackages` was not yet populated or lacked offline defaults.
2. **App Store Lock (`hideAppStore`):** Enabling "Lock / Hide App Store" in the Web Dashboard previously only hid `com.android.vending` on Device Owner (MDM) devices. Standard non-DO phones could still open Google Play Store, Xiaomi GetApps (`com.xiaomi.mipicks`), Samsung Galaxy Store (`com.sec.android.app.samsungapps`), or third-party stores (F-Droid, Aurora, APKPure) to install bypass apps.
3. **Elevated System Control & Uninstall Protection:** `ShomerAdminReceiver` was declared in `AndroidManifest.xml` with scary `<wipe-data />` / `<reset-password />` policies and was never activated on standard phones. Without Device Admin + Settings Anti-Tamper, a user in Locked Mode could still open Settings → Apps → Shomer+ → Uninstall / Force Stop or disable Accessibility / VPN.

In addition, users requested:
- Clear documentation differentiating **Android** (full OS-level app blocking, Play Store lock, anti-tamper, local CA/proxy) vs. **Apple iOS** (DNS filtering profile on standard iOS; full App Store & app-level lock requires Apple Supervised Mode / MDM).
- Fixing the native `<details>` + `▾` dropdown arrows in the Web Dashboard (`AndroidSetupBanner` and `DeviceEditor`) with smooth controlled expand/collapse and crisp Lucide `<ChevronDown />` icons.

---

## Decision

### 1. True Offline + Online App & App Store Enforcement (`hideAppStore`)
- Export `ANDROID_APP_STORE_PACKAGES` in `apps/web/lib/domain/services-catalog.ts` covering Google Play (`com.android.vending`), OEM stores (`com.xiaomi.mipicks`, `com.xiaomi.market`, `com.sec.android.app.samsungapps`, `com.huawei.appmarket`, `com.hihonor.appmarket`, `com.heytap.market`, `com.amazon.venezia`), and third-party APK stores (`org.fdroid.fdroid`, `com.aurora.store`, `cm.aptoide.pt`, `com.apkpure.aegon`).
- Extend `resolveBlockedAndroidPackages(policy)` to accept `hideAppStore?: boolean` and automatically include `ANDROID_APP_STORE_PACKAGES` when `hideAppStore` is enabled.
- Persist `hideAppStore` in Android `ShomerPrefs.kt` (survives reboots and offline launches).
- Add `AppGuardMatcher.defaultOfflineBlockedPackages(level, hideAppStore)` in `AppGuardMatcher.kt` so `ChannelGuardService.kt` enforces level-appropriate app blocks and App Store locks **even completely offline** (zero network dependency).
- Update `DeviceOwnerHardening.kt` to hide/unhide all `AppGuardMatcher.APP_STORE_PACKAGES` (not just `com.android.vending`) when running in Device Owner mode.

### 2. Clean Device Admin Uninstall Protection (Zero Scary Permissions)
- Strip `<wipe-data />`, `<reset-password />`, and `<force-lock />` from `mobile/android/src/main/res/xml/device_admin.xml`, leaving a clean `<uses-policies />` block strictly for uninstall protection.
- Wire `ShomerAdminReceiver.kt` with `onDisableRequested()`, `isAdminActive()`, `createActivateAdminIntent()`, and `deactivateAdmin()`.
- Display a single clean pill in `MainActivity.kt` when `lockMode != "unlocked"` and Device Admin is inactive; automatically hide it once active.
- Always call `ShomerAdminReceiver.deactivateAdmin(this)` during authorized `confirmDisconnectAndReset()` so Emergency Reset remains 100% safe and lockout-free.

### 3. Zero-Lockout Settings Anti-Tamper Guard (`SettingsTamperGuardMatcher.kt`)
- Keep all Settings, Package Installer, and VPN dialog packages in `AppGuardMatcher.NEVER_BLOCK_PACKAGES` (`com.android.settings`, `com.samsung.android.settings`, `com.miui.securitycenter`, `com.android.packageinstaller`, `com.google.android.packageinstaller`, `com.miui.packageinstaller`, `com.samsung.android.packageinstaller`, `com.android.vpndialogs`).
- Introduce pure-Kotlin `SettingsTamperGuardMatcher.kt` evaluated by `ChannelGuardService.kt` **only when `lockMode != "unlocked"`**.
- Require **ALL three invariants** before ejecting (`triggerBackWithShield`):
  1. Device is in locked mode (`lockMode != "unlocked"`).
  2. Active screen belongs to a monitored system Settings / PackageInstaller / VPN dialog package.
  3. Visible UI tokens explicitly reference **Shomer+** (`shomer`, `שומר`, `org.shomer.android`) **AND** a tamper action token (Uninstall / Force Stop / Clear Data / Deactivate Device Admin / Disable Accessibility / Disconnect VPN — in Hebrew & English across Stock AOSP/Pixel, Xiaomi/Poco MIUI & HyperOS, and Samsung One UI).
- Normal Settings screens (Wi-Fi, Bluetooth, Display, Sound, Battery, or managing other apps) are **NEVER** blocked.

### 4. Platform Differentiation (Android vs. Apple iOS)
- Explicitly state in the Web Dashboard setup guide and documentation:
  - **Android:** Full local OS-level enforcement — offline+online app-level blocking, Play Store & OEM store lock, WhatsApp Channel Guard, Device Admin uninstall protection, Settings anti-tamper, and local HTTPS/DNS filtering.
  - **Apple (iOS / iPadOS):** Standard iOS restricts third-party apps from blocking other installed apps or locking the App Store. Shomer+ provides encrypted DNS profile filtering on standard iOS; full App Store & app-level lock on Apple devices requires Apple Supervised Mode (MDM / Apple Configurator).

---

## Consequences

- **Positive:** Blocked apps (e.g., YouTube) and App Stores cannot be opened even in Airplane Mode. Locked Android devices resist casual uninstall, Force Stop, Accessibility disable, and VPN disconnect across Pixel, Xiaomi/Poco, and Samsung devices without ever locking the user out of Wi-Fi or general Settings.
- **Trade-off:** On non-Device-Owner Android phones, Device Admin activation requires one explicit user tap in Android's system dialog (OS security requirement). On Apple iOS, full app-level locking remains bounded by Apple's OS sandbox unless the device is Supervised.
