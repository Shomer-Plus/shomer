# ADR-0023: Zero-Sponsored Results, Google Shopping & Ad-Network Shield

- **Status:** Accepted
- **Date:** 2026-12-16
- **Extends:** ADR-0016, ADR-0021, ADR-0022

## Context
A 4-agent security audit revealed why Sponsored Results (`ממומן` / `Sponsored`), Google Shopping carousels, and ad networks leaked through:
1. `ads_trackers` was not enabled by default on any protection level (`basic`, `family`, `strict`, `kosher`).
2. `shopping.google.com`, `shopping.google.co.il`, `adservice.google.co.il`, `ads.google.com`, and `adsense.google.com` were accidentally allowed in `kosher` mode via `google.com` / `google.co.il` in `KOSHER_ESSENTIAL_ALLOWLIST`.
3. `/api/doh/[token]` checked `filter.allowedDomains` (which included `KOSHER_ESSENTIAL_ALLOWLIST`) before community feeds, and `community-doh-cache.ts` had no Ads/Trackers RAM feed.
4. Android `DnsPacketProcessor.shouldBlockDomain` let a parent allowlist (`google.com`) override more-specific sub-blocks in blacklist mode, and `ChannelGuardService` did not intercept Google Shopping (`tbm=shop`, `udm=28`), first-party ad clicks (`/aclk`, `googleadservices.com`), or Sponsored card clicks (`ממומן` / `Sponsored`).
5. `services/shomer-proxy/filter_core.py` did not strip `#tads`, `.pla-unit`, obfuscated Sponsored cards, or forward CSP `nonce` on injected `<style>` tags.

## Decision
Close every vector across all 4 layers at `$0` cost with strict Zero-Log privacy:
1. **Default-On Ad & Sponsored Shield:** Enable `ads_trackers` by default across `basic`, `family`, `strict`, `kosher`, and `full_lock`, with expanded Google Ads/Shopping, Native Clickbait (Taboola/Outbrain/MGID/Primis/Connatix/Artimedia/Browsi), Mobile Ad SDKs (AdMob/AppLovin/ironSource/UnityAds/Vungle/Pangle), and EasyListHebrew Israeli portal ad servers.
2. **RAM-Only HaGeZi Multi-Light Feed (91,597 domains):** Load `wildcard/light-onlydomains.txt` in `community-doh-cache.ts` and check `filter.explicitAllowedDomains` only so `google.com` never bypasses ad blocks.
3. **Android v0.6.0 Sponsored & Shopping Guard:** Fix `DnsPacketProcessor` longest-suffix precedence, merge `GOOGLE_AD_AND_SHOPPING_DOMAINS`, and extend `ChannelGuardService` + `AppGuardMatcher` to intercept Shopping tabs/URLs, `/aclk` & external ad-click redirects, and bounded Sponsored card clicks (`TYPE_VIEW_CLICKED`).
4. **Slice 3 Deep Proxy Zero-Flash Sponsored Stripper:** Add request-level ad-network & `/aclk` blocking, `204` ad subresource responses, balanced `O(n)` container stripping (`#tads`, `#tadsb`, `.pla-unit`, `.b_ad`, `.OUTBRAIN`), obfuscated `ממומן`/`Sponsored` card stripping, and CSP `nonce`-aware `<head>` CSS injection.
