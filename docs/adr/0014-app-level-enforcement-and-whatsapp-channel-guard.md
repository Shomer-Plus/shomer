# ADR-0014: App-Level Enforcement & Hardened WhatsApp Channel Guard

- **Status:** Accepted
- **Date:** 2026-12-15
- **Extends:** ADR-0004, ADR-0009

## Context
DNS filtering blocks network traffic for apps like TikTok, Instagram, and YouTube, but real-world kosher/family protection requires **app-level enforcement**:
1. Hiding unapproved native apps (TikTok, Instagram, YouTube, Play Store) on Android Device Owner devices via `DevicePolicyManager.setApplicationHidden()`.
2. Blocking **WhatsApp Channels** (`ערוצים` / `Updates`) inside WhatsApp while keeping normal WhatsApp chats and calls working.
3. Previously, `ShomerAdminReceiver.applyKosherPolicy()` existed as dead code never invoked during live policy sync, and `ChannelGuardService.kt` used exact string equality (missing `"Updates, 3 new"` / `"עדכונים, 3 חדשים"` and leaking `AccessibilityNodeInfo`).
4. Meanwhile, Google Play Protect Enhanced Fraud Protection blocks direct browser-sideloaded APKs declaring `BIND_ACCESSIBILITY_SERVICE`.

## Decision
1. **Two Signed Release Flavors (`standard` vs `enterprise`):**
   - `shomer-standard.apk` (`HAS_CHANNEL_GUARD=false`): Clean direct-download APK with full Dual-Stack DNS VPN + SafeSearch + Schedules, zero Accessibility permission.
   - `shomer-release.apk` (`HAS_CHANNEL_GUARD=true`): Full Device Owner / QR / ADB enterprise APK with native App Hiding (`setApplicationHidden`) + hardened `ChannelGuardService`.
2. **Wire Live App-Hiding into Policy Sync:** Both `MainActivity` and `ShomerVpnService` background sync invoke `DeviceOwnerHardening.applyAppPolicy()` whenever `DeviceOwner` is active, mapping `allowedAppIds` + `hideAppStore` from `/api/sync/policy` to native `setApplicationHidden()` calls (never hiding Shomer+, SystemUI, Phone, Settings, or approved essential apps).
3. **SOLID Pure `ChannelGuardMatcher`:** Extract WhatsApp Channel detection into a pure, testable Kotlin object (`ChannelGuardMatcher.kt`) supporting Hebrew & English substring/badge matching (`"Updates, 3 new"`, `"ערוצים"`, `"חיפוש ערוצים"`, `"Find channels"`, `"Explore channels"`), verified by JUnit tests (`ChannelGuardMatcherTest.kt`), while `ChannelGuardService` strictly recycles nodes.

## Consequences
- Device Owner phones enforce true app-level kosher protection (WhatsApp without Channels, Waze, Banks, Bit — zero TikTok/Instagram/YouTube/Play Store apps) synced live from the dashboard.
- Direct-download users still get clean, Play-Protect-compatible installation via `shomer-standard.apk`.
