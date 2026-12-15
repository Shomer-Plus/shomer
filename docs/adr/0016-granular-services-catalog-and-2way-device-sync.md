# ADR-0016: Granular Services & Categories Catalog and 2-Way Device Sync

- **Status:** Accepted
- **Date:** 2026-12-16
- **Extends:** ADR-0007, ADR-0013, ADR-0015

## Context
Users coming from Internet Rimon, NextDNS, or Control D expect 1-tap individual control over major services (TikTok, Instagram, YouTube, Telegram, Discord, Roblox, ChatGPT/AI, etc.) and clean categories (Adult, Gambling, Social, Video, Gaming, Dating, Ads & Trackers, AI Chatbots, News & Media, VPN/Proxy Bypass), plus the ability to customize settings directly from the Android app when the device is not Guardian-locked.

## Decision
1. **Pure Domain Catalog (`apps/web/lib/domain/services-catalog.ts`):** Define 16 individually toggleable services (complete Web + Mobile App API + Multi-CDN apex domains) and 10 user-facing categories, with zero overlap against `SHOMER_ALWAYS_ACCESSIBLE_DOMAINS`, `ALL_ISRAELI_ESSENTIAL_DOMAINS`, `whatsapp.net`, or root `googleapis.com`.
2. **Dynamic Family-Safe Upstream Routing:** Select upstream DoH/UDP pools based on `adult` + `ads_trackers` (`AdGuard Family`, `Cloudflare Family`, `CleanBrowsing Family`), scaling to 500k+ adult/malware domains at `$0` and zero device RAM bloat.
3. **2-Way Device Policy Sync (`PATCH /api/sync/policy`):** Authenticated by device Bearer token, strictly rejecting requests with `403 DEVICE_LOCKED` whenever `lockMode !== "unlocked"` and `403 FORBIDDEN_DEVICE_FIELD` if attempting to modify lock/PIN/schedule/uninstall settings.

## Consequences
- Families gain NextDNS/Rimon-grade granular control at `$0` across Web, Android, iOS/macOS DoH, and Windows.
- Device-side edits are cryptographically bounded by server-side `lockMode` enforcement.
