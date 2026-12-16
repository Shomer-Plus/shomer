# ADR-0022: App-Level Blocking, AI/Video/News Coverage, Google Tab Guard & Slice 3 Deep Proxy

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue:** #100
- **Supersedes / Extends:** ADR-0014, ADR-0016, ADR-0021

## Context
Real-device Android QA revealed four structural gaps that DNS-only blocking cannot close alone:
1. **Inline `data:image/*;base64` Flash on Search:** Google Search embeds base64 thumbnails directly inside the HTML document, causing a brief visual flash on initial load/refresh before external CDN blocks take effect.
2. **Google Search Tabs & Embedded AI Mode:** Google Search exposes Images, Videos, News, and AI Mode tabs directly inside the search experience, while browsers/apps ship built-in AI assistants (Gemini, ChatGPT, Claude, Copilot, Perplexity, Meta AI, Grok).
3. **Video Streaming & News Gaps:** Video CDNs and news portals require broader domain coverage alongside `youtube` and `news_gossip`.
4. **App-Level Blocking:** Blocking a service's domains still lets a user open the installed Android app (e.g., YouTube, TikTok, Chrome) and see cached UI. Users expect **application-level blocking** where tapping a blocked app immediately prevents it from opening.

## Decision
Implement a 3-layer zero-cost, 100% open-source architecture:
1. **Expanded Service & App Package Catalog (`apps/web/lib/domain/services-catalog.ts`):**
   - Add `chrome_browser` and `news_portals` services; expand `chatgpt_ai`, `youtube`, `video`, and `news_gossip`.
   - Map every service to canonical Android package IDs (`androidPackages`) and derive `blockedAppPackages` + `googleTabGuard` (`blockImages`, `blockVideos`, `blockNews`, `blockAiMode`) in `/api/sync/policy`.
2. **Android App-Level Guard & Google Tab Guard (`mobile/android` v0.5.0):**
   - Extend `ChannelGuardService` (AccessibilityService) with pure `AppGuardMatcher` to intercept blocked app launches (`GLOBAL_ACTION_HOME` + full-screen `BlockedAppActivity`) with zero frames leaked, and block disallowed Google Search tabs (`Images`, `Videos`, `News`, `AI Mode`) inside Chrome and Google App.
   - Extend `DeviceOwnerHardening.applyAppPolicy` to dynamically hide/unhide `blockedAppPackages` via `DevicePolicyManager.setApplicationHidden`.
3. **Slice 3 — Open-Source Self-Hosted Deep Proxy (`services/shomer-proxy/`):**
   - Provide a Dockerized, zero-log `mitmproxy` content filter that syncs live from `/api/sync/policy`, blocks Google Images/Videos/News/AI Mode URLs (`tbm=isch`, `udm=2`, `tbm=vid`, `udm=7`, `udm=39`, `tbm=nws`, `udm=50`) with HTTP 403 before a single pixel renders, and strips `data:image/*;base64`, `<img>`, `<video>`, video `<iframe>`, and AI Overview blocks directly from HTML/CSS.

## Consequences
- Zero-frame app-level blocking works on standard Android phones (via Accessibility AppGuard) and natively at OS level on Device Owner devices.
- Users who want zero-flash base64 image & Google tab stripping can run `docker compose up -d` in `services/shomer-proxy/` at `$0` cost with full zero-log privacy.
