# ADR-0026: Rimon-Style On-Device Local CA & Local HTTPS Proxy for Normal Chrome

- **Status:** Accepted
- **Date:** 2026-12-16
- **Supersedes:** ADR-0025 (removes separate browser UI; reuses `HtmlDomSanitizer` inside system-wide Chrome proxy)

## Context
Users do not want a separate third-party browser app — they expect Shomer+ to take system-level control of their normal phone and normal Chrome browser, matching how **Internet Rimon (Netspark Mobile)** and **AdGuard for Android** work:
- Per-device **Local CA Certificate** installed in Android User CA store (trusted natively by Chrome/Chromium without root).
- **Local On-Device HTTP/HTTPS Filtering Proxy** (`127.0.0.1:8899`) wired automatically via Android 10+ `VpnService.Builder.setHttpProxy(ProxyInfo)`.

## Decision
1. Remove the separate "Shomer+ Clean Browser" button and `ShomerBrowserActivity` intent-filter so the app stays clean and system-native.
2. Implement `LocalCaManager.kt` (using MIT-licensed `bcpkix-jdk18on`) to generate a unique per-device `Shomer+ Local CA` stored strictly on-device (never uploaded, `$0`, Zero-Log) and sign leaf certificates on-the-fly in RAM strictly for search engines (`*.google.*`, `*.bing.com`).
3. Implement `LocalFilteringProxy.kt` running inside `ShomerVpnService`:
   - Blocks disallowed domains at `CONNECT` before opening any upstream socket (0 bytes, 0 flash).
   - Performs local TLS HTML sanitization (`HtmlDomSanitizer.sanitizeHtml`) ONLY for search engines (`*.google.*`, `*.bing.com`) when the user has installed `Shomer+ Local CA`.
   - Passes ALL other traffic (banking, WhatsApp, apps, and all sites before CA install) as raw zero-MITM TCP passthrough so nothing ever breaks.
