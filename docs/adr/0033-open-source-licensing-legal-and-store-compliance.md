# ADR-0033: Open-Source Licensing, Legal Hygiene & App Store Compliance

- **Status:** Accepted
- **Date:** 2026-12-19
- **Context:** Shomer+ is a 100% free ($0 / ₪0), MIT-licensed open-source content protection and cybersecurity platform. As we adopt best-in-class patterns from NextDNS, RethinkDNS, AdGuard Home, Blocky, HaGeZi, OISD, and GantMan `nsfw_model`, and prepare for Google Play Store / public distribution, we must maintain airtight legal, licensing, privacy, and store-policy compliance.

## Decision

### 1. Open-Source License Compatibility Rules (MIT Repository)
| External Source | License | Legal Rule for Shomer+ (MIT) |
| --- | --- | --- |
| **GantMan `nsfw_model`** (MobileNetV2 TFLite) | **MIT** | **Permitted to bundle & adapt.** Keep copyright notice in `THIRD_PARTY_NOTICES.md`. |
| **RethinkDNS** (`celzero/rethink-app`), **Blocky** | **Apache-2.0** | **Permitted to adapt patterns or vendor Apache-2.0 modules** with full Apache-2.0 license text, modification notices, and `NOTICE` file preserved in `THIRD_PARTY_NOTICES.md`. |
| **AdGuard Home**, **Pi-hole** (Source Code) | **GPL-3.0 / EUPL** | **DO NOT copy source code** into our MIT codebase (copyleft viral propagation). Re-implement architectural concepts (e.g., CNAME uncloaking, DNS rebinding protection) clean-room in our own code. |
| **HaGeZi**, **OISD**, **StevenBlack** (Blocklists) | **GPL-3.0 / Open Data** | **Permitted as runtime data feeds.** Plain domain lists (`.txt` / hosts) are factual data, not linked executable code. Fetch & compile them in our own clean-room compiler without copying GPL scripts, and credit maintainers in `THIRD_PARTY_NOTICES.md`. |

### 2. Google Play Store Compliance (`VpnService` & `AccessibilityService`)
When publishing `Shomer+` to Google Play Store:
1. **`VpnService` Exception (Parental Control & Device Security):**
   - Explicitly declare **Parental Control / Content Filtering** as core functionality in Play Console's `VpnService` Declaration Form.
   - Display a **Prominent In-App Disclosure & Explicit Consent Dialog** *before* invoking `VpnService.prepare()`, clearly stating that the local VPN filters DNS/web traffic **on-device only** and never routes traffic through third-party ad/monetization proxies.
   - Ensure all upstream DNS queries use encrypted transport (DoH/DoT) when leaving the device.
   - Register under a verified **Organization Play Console account** (D-U-N-S verified) as required by Google Play for sensitive `VpnService` / monitoring APIs.
2. **`AccessibilityService` Compliance:**
   - Declare `IsAccessibilityTool` / `IsMonitoringTool` accurately where required.
   - Show a **Prominent In-App Disclosure** explaining the exact purpose (blocking restricted apps/stores and WhatsApp Channels only — zero keylogging, zero message reading, zero cloud upload) before opening Android Accessibility settings.
3. **Data Safety & Privacy Law (Israeli Privacy Protection Law / GDPR / COPPA):**
   - **Zero-Log Default:** Browsing history and DNS query logs NEVER leave the user's device in Local Mode.
   - Only household account email, device name, protection tier, and aggregate anonymized block counters are stored in PostgreSQL (`DATABASE_URL`).
   - Provide 1-click account & device deletion.

### 3. Honest Capability Disclosure (Anti-Misrepresentation Rule)
Never claim "100% unbypassable" without stating platform boundaries clearly in the UI and documentation:
- **Android Standard APK:** Protects normal usage; for teens/children who might disable VPN or uninstall the app, **Device Owner QR provisioning** (after factory reset) is explicitly recommended.
- **SSL-Pinned Native Apps (Instagram, Telegram, X, Opera):** Cannot be inspected internally; protected by blocking the native app itself and using the filtered browser.
- **iOS (Non-Supervised):** Limited to encrypted DoH/DNS filtering (blocks adult domains + enforces SafeSearch, does not lock native apps).

## Consequences
- Zero license contamination risk; Shomer+ stays cleanly MIT-licensed and legally auditable.
- Clear path to Google Play Store approval alongside direct signed APK & Device Owner QR distribution.
