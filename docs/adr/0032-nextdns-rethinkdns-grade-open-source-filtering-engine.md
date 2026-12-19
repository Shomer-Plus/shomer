# ADR-0032: NextDNS / RethinkDNS / AdGuardHome-Grade Open-Source Filtering Engine

- **Status:** Proposed
- **Date:** 2026-12-19
- **Context:** Shomer+ aims to deliver world-class, 100% free ($0 / ₪0 forever) content protection rivaling NextDNS, AdGuard Home, RethinkDNS, and commercial Israeli filters — without paid cloud proxy infrastructure and with zero browsing history sent to external servers.

## Research Findings (Verified Open-Source Ecosystem)
| Project | License | Core Engineering Pattern to Adopt |
| --- | --- | --- |
| **RethinkDNS** (`celzero/rethink-app` & `serverless-dns/blocklists`) | Apache-2.0 / MPL-2.0 | On-device compiled trie/radix blocklists (190+ feeds), per-app Android `VpnService` UID firewall, encrypted DoH/DoT/ODoH resolver. |
| **AdGuard Home** & **Blocky** | GPL-3.0 / Apache-2.0 | **CNAME Uncloaking** (inspects full CNAME resolution chain so adult/ad CDNs behind first-party subdomains cannot bypass DNS rules), multi-upstream failover. |
| **HaGeZi** (`hagezi/dns-blocklists`) & **OISD** | GPL-3.0 / Open | CNAME-optimized, zero-breakage community feeds: NSFW (100K+), Threat Intel (500K+), DoH/VPN Bypass (15K+), Gambling (50K+). |
| **GantMan `nsfw_model`** (MobileNetV2 1.4 TFLite) | MIT | 5-class offline NSFW image classifier (`drawings`, `hentai`, `neutral`, `porn`, `sexy`) running in ~15–25ms on Android via TensorFlow Lite (`[1, 224, 224, 3]` normalized `[0, 1]`). |

## Decision (4-Phase Open-Source Rollout)
1. **Phase 1 — Nightly Compiled Binary Blocklist Pack (GitHub Actions → Free CDN):**
   - Run a nightly GitHub Actions compiler that fetches **HaGeZi NSFW + TIF + DoH/VPN Bypass + Gambling + OISD**, deduplicates into a compact reversed-domain trie/binary pack (`< 3MB` gzipped), signs it with SHA-256, and publishes to a dedicated `blocklists-latest` GitHub Release.
   - Android (`ShomerVpnService`) and Windows (`Shomer.exe`) download delta updates automatically for **< 0.1ms offline lookup** across 600,000+ domains at **$0 server cost**.
2. **Phase 2 — Recursive CNAME Uncloaking & Anti-Bypass:**
   - Upgrade both Android and Windows DNS resolvers to inspect CNAME answer records before returning responses to the OS; if any CNAME target matches the local trie, return `NXDOMAIN` immediately.
3. **Phase 3 — On-Device TFLite NSFW Image Guard (Android):**
   - Integrate quantized MobileNetV2 (`nsfw_mobilenet_v2.tflite`, ~5MB, MIT) inside `LocalFilteringProxy` for non-allowlisted websites: decode JPEG/WebP/PNG responses, run offline TFLite inference (`porn + hentai + sexy` threshold tuned per protection tier), and replace flagged images with a clean transparent/blocked placeholder **before** Chrome renders a single pixel.
4. **Phase 4 — Per-App UID Firewall (RethinkDNS Pattern):**
   - Enhance `ShomerVpnService` with per-app UID rules (block Wi-Fi/Cellular independently for high-risk apps like browsers with built-in VPNs) complementing Accessibility `AppGuard`.

## Consequences
- Closes the gap with NextDNS & commercial Israeli filters at **$0 ongoing cloud cost**, 100% open-source, and zero user privacy compromise.
- Clear legal & license hygiene: Apache-2.0 / MIT libraries in client binaries, nightly compiled data feeds clearly attributed in `THIRD_PARTY_NOTICES.md`.
