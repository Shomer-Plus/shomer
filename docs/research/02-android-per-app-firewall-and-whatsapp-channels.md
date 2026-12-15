# Research 02: Android App-Level Blocking, Non-Root Per-App Firewalls & WhatsApp Channels

> **Goal:** Deliver true **app-level protection** (blocking TikTok, Instagram, YouTube, Play Store, and WhatsApp Channels while keeping WhatsApp chats/calls, Waze, Banks, and Bit working) across both **Standard (Non-Root)** and **Enterprise (Device Owner)** Android phones.

---

## 1. How Industry Leaders Architect Android Filtering

| Project / Solution | Architecture | Pros | Limitations |
|---|---|---|---|
| **RethinkDNS / NetGuard** (FOSS) | Full-tunnel `VpnService` (`0.0.0.0/0` + `::/0`) + user-space TCP/IP stack (`gVisor netstack` / `lwIP`) + per-UID firewall + TLS SNI inspection | Blocks **any app's internet access per-app** without root or Device Owner; inspects TLS SNI on port 443 to defeat hardcoded DoH IPs | Higher battery/CPU than DNS-only split tunnel; requires native Go/C++ JNI stack (`tun2socks` / `netstack`) |
| **AdGuard / NextDNS** | Split-tunnel DNS `VpnService` + DoH/DoT + optional local HTTPS proxy (CA cert) | Ultra-lightweight, native browsing speed, zero battery drain | Without CA cert (MitM), cannot filter inside HTTPS paths; without Device Owner, apps remain visible on home screen |
| **Hadran / NetFree Mobile / Kosher MDM** | **Android Enterprise Device Owner** (`dpm set-device-owner` / 6-tap QR) + `setApplicationHidden` + `setAlwaysOnVpnPackage(lockdown=true)` + `DISALLOW_UNINSTALL_APPS` | **Hermetic app-level protection:** Play Store, TikTok, Instagram, YouTube apps literally disappear from the OS; cannot be bypassed or uninstalled | Requires factory-reset QR scan or ADB setup (ideal for shops/parents/B2B resellers) |

---

## 2. Shomer+ Two-Tier Android Strategy (Best of Both Worlds)

### Tier 1: `shomer-standard.apk` (Any Android Phone — 1-Tap Install, Zero Factory Reset)
1. **Already Live (`v0.0.6`):**
   - Dual-Stack IPv4 + IPv6 local DNS VPN (`ShomerVpnService.kt` + `DnsPacketProcessor.kt`)
   - Hardcoded public DNS sinkholing (`8.8.8.8`, `1.1.1.1`, `9.9.9.9`) + DoH canary blocking
   - Local SafeSearch VIP rewriting (Google, Bing, YouTube Restricted) + `HTTPS/SVCB` Type 65 suppression
   - 30-second DNS TTL clamping + 15-second background auto-sync + `ShomerBootReceiver`
2. **Next Evolution (Tracked in Issue `#61` — NetGuard/RethinkDNS Per-App Blocking):**
   - **Per-App Network Isolation without Root:** Even without Device Owner, `VpnService` can block specific installed apps' internet access completely (e.g., `com.zhiliaoapp.musically`, `com.instagram.android`, `com.google.android.youtube`, `org.telegram.messenger`) by capturing their traffic or blocking all of their DNS/SNI endpoints — AND guiding users to enable Android's built-in **Settings → VPN → Shomer+ → Always-on VPN + Block connections without VPN** (OS-level lockdown!).
   - **Battery Survival on Xiaomi/Poco (MIUI/HyperOS) & Samsung:** Prompt for `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` during onboarding + detect if Android Private DNS (`Settings.Global.getString(cr, "private_dns_mode") == "hostname"`) is active and show a 1-tap fix banner so users never silently bypass the VPN.

### Tier 2: `shomer-release.apk` (Device Owner — True Kosher / Kids Hermetic Mode)
- **Already Wired (`v0.0.6`, ADR-0014):**
  - `DeviceOwnerHardening.applyAppPolicy()` natively hides Play Store (`com.android.vending`) and unapproved social/video apps (`TikTok`, `Instagram`, `Threads`, `YouTube`, `Facebook`, `Snapchat`, `X`, `Telegram`, `Reddit`, `Discord`) via `DevicePolicyManager.setApplicationHidden()`.
  - Hardened `ChannelGuardService` + `ChannelGuardMatcher` blocks WhatsApp Channels (`ערוצים` / `עדכונים` / `"Updates, 3 new"` / deep-link channel directory headers) while keeping WhatsApp chats & calls 100% functional.
  - `setAlwaysOnVpnPackage(admin, pkg, false)` + `DISALLOW_CONFIG_VPN` + `DISALLOW_CONFIG_PRIVATE_DNS` + `DISALLOW_SAFE_BOOT` + `DISALLOW_ADD_USER` + `DISALLOW_INSTALL_UNKNOWN_SOURCES`.
- **Next Hardening:**
  - Support `setAlwaysOnVpnPackage(admin, pkg, /*lockdownEnabled=*/true)` toggle for Strict/Kosher Device Owner profiles once full-tunnel/DNS-fallback is verified.
  - Gate `confirmDisconnectAndReset()` behind `/api/sync/verify-pin` when `lockMode == "guardian_pin"`.
