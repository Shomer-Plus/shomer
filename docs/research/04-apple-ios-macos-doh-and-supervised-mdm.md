# Research 04: Apple (iOS / iPadOS / macOS) — Per-Device RFC 8484 DoH & Supervised MDM

> **Goal:** Deliver **real, dynamic per-device Shomer+ filtering on iPhone, iPad, and Mac at `$0`** (following the **NextDNS** and **Control D** architecture), while keeping 100% honesty about Apple's Supervised vs. Unsupervised OS boundaries and never blocking Android progress.

---

## 1. Honest Capability Matrix: Unsupervised vs. Supervised Apple Devices

| Capability | Unsupervised iOS/macOS (Standard `.mobileconfig`) | Supervised iOS/iPadOS (Apple Configurator 2 / ABM + NanoMDM) |
|---|---|---|
| **Dynamic Per-Device DNS Filtering (TikTok, Instagram, YouTube, Kosher Business, Shabbat Schedules, SafeSearch)** | **YES** (via `com.apple.dnsSettings.managed` + per-device RFC 8484 DoH `ServerURL`) | **YES** |
| **Captive Portal / Hotel Wi-Fi Safety (`OnDemandRules`)** | **YES** | **YES** |
| **Prevent User from Disabling DNS (`ProhibitDisablement`)** | No (user can toggle DNS in Settings) | **YES** (OS-enforced) |
| **Hide App Store & Whitelist Approved Apps (`com.apple.applicationaccess`)** | No (silently ignored by iOS) | **YES** (100% native OS enforcement) |
| **Prevent Profile Removal (`PayloadRemovalDisallowed`)** | No (removable in Settings) | **YES** (locked to MDM) |
| **macOS Web Content Filter (`FilterType=BuiltIn`)** | **NO** (unsupported by macOS; requires Network Extension or DoH) | **NO** (use per-device DoH + browser policy payloads) |

---

## 2. The `$0` Breakthrough: Per-Device RFC 8484 DoH Endpoint (`/api/doh/[deviceId]`)

### How NextDNS & Control D Solve Apple Filtering Without an App Store App
Apple's `com.apple.dnsSettings.managed` payload natively supports **RFC 8484 DNS-over-HTTPS** with any custom HTTPS `ServerURL`:
```xml
<key>DNSSettings</key>
<dict>
    <key>DNSProtocol</key>
    <string>HTTPS</string>
    <key>ServerURL</key>
    <string>https://shomer-plus.onrender.com/api/doh/DEVICE_DOH_TOKEN</string>
</dict>
```
When the iPhone or Mac resolves ANY domain (in Safari, Chrome, TikTok app, Instagram app, YouTube app):
1. iOS/macOS sends a standard binary RFC 8484 DNS wire-format query (`POST application/dns-message` or `GET ?dns=<base64url>`) to `/api/doh/[dohToken]`.
2. Our server looks up that device's cached `deriveEffectiveDnsFilter(device.policy, new Date())` (with a 15-second in-memory TTL cache so Neon Postgres stays near zero CU!).
3. If the queried domain is blocked (or Shabbat/Quiet Hours is active), we return an instant binary `NXDOMAIN` (`application/dns-message`)!
4. If SafeSearch applies, we return the SafeSearch VIP (`216.239.38.120`) + `NODATA` for `HTTPS` (Type 65)!
5. Otherwise, we forward the binary wire query over HTTPS to `https://family.cloudflare-dns.com/dns-query` (`1.1.1.3`) and return the response!

### Additional macOS Hardening Inside `.mobileconfig`
- Remove the non-functional `com.apple.webcontent-filter` (`BuiltIn`) payload on macOS.
- Add official managed browser preference payloads (`com.google.Chrome`, `com.microsoft.Edge`, `org.mozilla.firefox`) setting `DnsOverHttpsMode = off` so browsers cannot bypass `com.apple.dnsSettings.managed`.
- Use `deterministicUuid(deviceId)` in `ios-profile-builder.ts` (matching `macos-profile-builder.ts`) and add `OnDemandRules` for captive portals (`captive.apple.com`, local `.local` domains).

---

## 3. Tracked Roadmap (Issues `#58` & `#62`)
- **Phase 1 (Issue `#62` — `$0`, Immediate Apple Upgrade):** Implement pure RFC 8484 wire parser/responder + `/api/doh/[dohToken]` route + update `ios-profile-builder.ts` & `macos-profile-builder.ts` to point `ServerURL` to the device's live Shomer+ DoH endpoint.
- **Phase 2 (Issue `#58` — Supervised B2B/Family Lock):** Integrate NanoMDM enrollment + Apple Configurator 2 supervision guide for shops and parents needing unremovable App Store & app-whitelist locks on iPhones.
