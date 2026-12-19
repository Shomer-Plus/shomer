# Shomer+ Master Architecture Blueprint (`v0.1.0` — NextDNS-Grade Security + Eye Protection + Zero-Jank UI)

> **Purpose:** Single, self-contained, zero-ambiguity engineering specification for the next major rollout of **Shomer+ (`content-protection`)**. Every architectural decision, open-source reference, legal constraint, file path, TDD seam, and verification gate is specified here so implementation can proceed slice-by-slice without open questions.
>
> **Core Mission:** Deliver a **100% Free ($0 / ₪0 forever), Open-Source (MIT), Privacy-First** platform that combines **NextDNS-grade cybersecurity & DNS intelligence** with **Rimon/NetFree-grade eye protection** across Android, Windows, iOS/macOS, and home routers.

---

## 1. Unified Capability Matrix (NextDNS Security + Eye Protection)

| Layer | Capability | Inspiration / Reference | Target Platforms | Implementation Status / Slice |
| --- | --- | --- | --- | --- |
| **L1 · Network DNS** | 600K+ Domain Local Binary Trie (HaGeZi NSFW, TIF, Gambling, DoH/VPN Bypass + OISD) | RethinkDNS + HaGeZi + OISD | Android, Windows, Web DoH | **Slice 2** (Nightly GitHub Actions Compiler → Free Release CDN) |
| **L1 · Network DNS** | **CNAME Uncloaking** (blocks trackers & adult CDNs behind 1st-party CNAMEs) | AdGuard Home + Blocky + NextDNS | Android, Windows, Web DoH | **Slice 3** (Clean-room recursive CNAME check) |
| **L1 · Network DNS** | **Cybersecurity Shields** (Malware/Phishing TIF, Cryptojacking, DNS Rebinding, IDN Homograph `xn--` check, Newly Registered Domains) | NextDNS Security | Android, Windows, Web DoH | **Slice 3** |
| **L1 · Anti-Bypass** | **QUIC/HTTP3 Drop (UDP 443)** + **DoT/DoQ Block (TCP/UDP 853)** + **Public DoH Sinkhole** + Browser HKLM DoH Lock | Enterprise Firewalls / CleanBrowsing | Android (`VpnService`), Windows (`Shomer-*` Firewall) | **Slice 4** (Hardening existing rules + UDP 443/853 enforcement) |
| **L2 · Search & Media** | Forced **SafeSearch** (Google, Bing, DuckDuckGo) + **YouTube Restricted Mode** (`restrict.youtube.com`) | NextDNS Parental Control | Android, Windows, iOS/macOS DoH | Already active; verify CNAME rewrite parity in **Slice 3** |
| **L2 · Pre-Render DOM** | Zero-Flash HTML/DOM Sanitizer (strips Google Images `udm=2`, AI Mode `udm=50`, Sponsored Ads, YouTube Shorts before first paint) | Rimon Local Proxy | Android (`LocalFilteringProxy`) | Live & E2E-verified on Android 14 VM |
| **L3 · On-Device AI Vision** | **Offline TFLite NSFW Image Guard** (`GantMan/nsfw_model` MobileNetV2 1.4, MIT, ~5MB, 15–25ms, 0 cloud cost) | NSFWJS / GantMan `nsfw_model` | Android (`LocalFilteringProxy`) | **Slice 5** (Optional per tier: `kosher`, `strict`, `family`) |
| **L4 · OS & App Guard** | Native App & Store Lock (`YouTube`, `TikTok`, `Play Store`, `GetApps`, `Telegram`, `Instagram`) + **WhatsApp Channels Guard** + **Per-App UID Firewall** | RethinkDNS + Device Owner | Android (`AppGuard`, `ChannelGuard`, `VpnService`) | `AppGuard` + `ChannelGuard` + QR live; UID Firewall in **Slice 6** |
| **L5 · Web & UX** | **Zero-Jank Adaptive `HeroWaveCanvas`** (< 5% CPU on low-end laptops), E4 Titanium Hero, Honest Onboarding Matrix, Neon DB Hygiene | Vercel / Linear / Apple | Web (`apps/web`) | **Slice 1** (Immediate) |

---

## 2. Ordered Implementation Playbook (Zero-Question Vertical Slices)

All slices follow `AGENTS.md` strict rules: **Host-Safety Policy** (never touch host OS DNS/firewall/port 53), **TDD at public seams**, **ESLint domain boundaries**, and `pnpm typecheck` + `pnpm lint` + `pnpm test` + `pnpm build` green before every PR.

### Slice 1 — Low-End Hardware Performance & Database Hygiene (ADR-0030 & ADR-0031)
- **Goal:** Eliminate main-thread lag on weak computers while keeping the exact luminous wave look, and lock down E2E DB hygiene.
- **Files:**
  - `apps/web/components/hero-wave-canvas.tsx`
    - Add `IntersectionObserver` + `document.visibilitychange` pause (zero `requestAnimationFrame` when off-screen or hidden).
    - Pre-render photon & focal-star radial gradients once onto offscreen `<canvas>` sprites per theme; replace 22 per-frame `createRadialGradient()` calls with `ctx.drawImage()`.
    - Detect hardware tier (`navigator.hardwareConcurrency <= 4`, `deviceMemory <= 4`, or rolling frame time `> 28ms`):
      - High tier: 24 strands × 84 samples, 10 wing rings, `dpr <= 1.5`.
      - Low-power tier: 12 strands × 48 samples, 5 wing rings, 30fps cap, `dpr = 1`.
      - `prefers-reduced-motion`: static crisp SSR SVG only (0 RAF loops).
  - `scripts/neon-cleanup-qa.sql` (audited transaction script for manual execution in Neon SQL Editor; strictly preserves `eliyahutrab@gmail.com` and `demo@shomer.app`).
- **Acceptance Criteria:**
  - CPU usage on throttled 6× CPU Chrome DevTools < 8% when Hero visible, 0% when scrolled below fold.
  - All web unit tests, typecheck, lint, and build pass with 0 errors.

### Slice 2 — Nightly Open-Source Blocklist Compiler & Delta Sync (ADR-0032 Phase 1)
- **Goal:** Give Android, Windows, and Web DoH access to **600,000+ community-maintained domains** (HaGeZi NSFW, TIF, Gambling, DoH/VPN Bypass + OISD) at **$0 cloud cost** with `< 0.1ms` offline lookup.
- **Files:**
  - `scripts/compile-blocklists.mjs` (clean-room Node script):
    - Downloads raw text feeds from official HaGeZi & OISD GitHub mirrors.
    - Normalizes, deduplicates, strips comments/wildcards, and emits compact category-tagged compressed packs (`nsfw.bin.gz`, `tif.bin.gz`, `bypass.bin.gz`, `gambling.bin.gz`, `ads.bin.gz`) + `manifest.json` with SHA-256 checksums and domain counts.
  - `.github/workflows/nightly-blocklists.yml`:
    - Cron `0 3 * * *` + `workflow_dispatch`.
    - Compiles packs, runs unit verification against canary adult/phishing/allowlist domains (must block `pornhub.com`, must NEVER block `dirshu.co.il`, `gov.il`, `google.com`), and publishes to GitHub Release tag `blocklists-latest`.
  - `apps/web/lib/domain/blocklist-manifest.ts` (pure domain types + parser).
  - Android & Windows delta fetcher (`BlocklistSyncManager`) verifying SHA-256 before atomic swap.

### Slice 3 — CNAME Uncloaking & NextDNS Cybersecurity Shields (ADR-0032 Phase 2)
- **Goal:** Close DNS evasion gaps (CNAME cloaking, DNS rebinding, IDN homograph phishing, cryptojacking) across Web DoH, Windows `Shomer.exe`, and Android `ShomerVpnService`.
- **Files:**
  - `apps/web/lib/domain/dns-security.ts` (pure domain rules):
    - `isDnsRebindingIp(ip)` (blocks private RFC1918/loopback/link-local answers returned for external public domains).
    - `isSuspiciousIdnHomograph(domain)` (flags mixed-script `xn--` punycode spoofing).
    - `extractCnameChain(dnsPacket)` + `evaluateCnameChain(cnames, matcher)` (if any CNAME alias hits blocklist → return `NXDOMAIN`).
  - Mirror pure CNAME uncloaking & DNS rebinding check in:
    - `apps/desktop-windows/Shomer.Core/Dns/DnsPacketFilter.cs`
    - `mobile/android/app/src/main/java/com/shomer/android/vpn/LocalDnsForwarder.kt`
- **TDD Seams:** Unit tests with synthetic raw DNS wire packets containing CNAME chains (`metrics.news.co.il -> CNAME tracker.evil.com`), RFC1918 rebinding replies (`evil.com -> 192.168.1.1`), and clean Israeli essentials (`dirshu.co.il` unaffected).

### Slice 4 — Anti-Bypass Network Hardening: QUIC/HTTP3 & DoT/DoQ (ADR-0032)
- **Goal:** Prevent browsers and apps from bypassing DNS/DOM inspection via QUIC (UDP 443) or DoT/DoQ (TCP/UDP 853).
- **Android (`ShomerVpnService.kt`):**
  - Drop outbound UDP 443 (forces Chrome/WebView immediate seamless fallback to TCP TLS where `LocalFilteringProxy` inspects and sanitizes HTML/images with zero flash).
  - Drop outbound TCP/UDP 853 (blocks hardcoded DoT/DoQ bypass).
- **Windows (`FirewallManager.cs` — inside Docker/CI test harness only, NEVER run on dev host!):**
  - Add removable `Shomer-Block-DoT-853` (TCP/UDP 853) and optional `Shomer-Block-QUIC-443` rules, guaranteed removed on Disable / Exit / Crash / Uninstall / `Reset-ShomerNetwork.ps1` (Anti-Lockout Contract).

### Slice 5 — On-Device TFLite NSFW Vision Guard for Android (ADR-0032 Phase 3)
- **Goal:** Close the #1 remaining eye-protection gap (inappropriate images on general news/shopping websites) **offline, on-device, at ₪0/month**, without uploading a single image to any server.
- **Model:** `GantMan/nsfw_model` MobileNetV2 1.4 quantized `.tflite` (MIT License, ~5MB).
- **Preprocessing Contract (Critical):**
  - Input tensor `[1, 224, 224, 3]` Float32 normalized to `[0.0f, 1.0f]` (`pixel / 255.0f` — NO `127.5` mean subtraction).
  - Output classes: `["drawings", "hentai", "neutral", "porn", "sexy"]`.
- **Execution Pipeline (`LocalFilteringProxy.kt`):**
  - Skip allowlisted domains (`dirshu.co.il`, etc.) and tiny UI icons (`< 4KB` or `< 64×64px`).
  - Run TFLite inference on a bounded worker pool (`max 2 concurrent threads`) with LRU hash cache (SHA-256 of image URL/bytes → cached verdict so repeated images take `0ms`).
  - Tier thresholds:
    - `strict` / `kosher`: block if `porn + hentai + sexy >= 0.45`.
    - `family`: block if `porn + hentai >= 0.55` or `sexy >= 0.75`.
  - When flagged, return a clean neutral `1×1` / subtle SVG placeholder **before** Chrome paints the image.
- **Verification:** Android JVM unit tests + Android 14 Cloud Emulator VM E2E proving latency `< 40ms` per image, zero OOM, and clean rendering on safe sites.

### Slice 6 — Per-App UID Firewall & Play Store Readiness (ADR-0033)
- **Android:**
  - Per-app UID blocking inside `VpnService` (inspired by RethinkDNS Apache-2.0) to cut network access to high-risk/bypass apps (Opera, Brave, Tor, third-party VPNs) even if Accessibility is paused.
  - Dedicated **Prominent Disclosure Dialogs** for `VpnService` and `AccessibilityService` matching 2025/2026 Google Play Console requirements.
- **Web Onboarding & Public Transparency:**
  - Add an honest, crystal-clear **"What Shomer+ Protects & How to Lock a Child's Device"** section in `/guide` explaining Standard APK vs Device Owner QR, SSL-pinned apps, and iOS DoH boundaries.

---

## 3. Non-Negotiable Safety & Quality Gates
1. **Host Safety (`AGENTS.md` Rule #1):** Zero host OS DNS/firewall/registry/installer execution on the developer machine. All Windows/Android/DB verification runs in Docker or GitHub Actions Cloud VMs.
2. **License Hygiene (`ADR-0033`):** Zero GPL source code copied into our MIT repo; all MIT/Apache-2.0/blocklist attributions maintained in `THIRD_PARTY_NOTICES.md`.
3. **Zero-Cost Guarantee:** Every component in Slices 1–6 runs at **$0 / ₪0 recurring server cost** (GitHub Actions free tier + GitHub Releases CDN + on-device execution).
