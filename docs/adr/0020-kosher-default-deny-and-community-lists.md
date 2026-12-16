# ADR-0020: True Default-Deny Kosher Allowlist Mode, Community Blocklist Feeds & Dashboard Search

## Status
Accepted (2026-12-16)

## Context
In real-world Kosher Business phones (Hadran / Askan / Nativ), a blacklist-only approach is insufficient because millions of shopping, gossip, video, and uncategorized sites (e.g. `shein.com`) remain accessible unless manually blocked. Users need true **Default-Deny (`allowlistOnly`)** protection in Kosher mode, backed by curated Israeli essential services, open-source community threat/NSFW feeds (HaGeZi), and a live search bar in the Dashboard to inspect and toggle any site or service in 1 tap.

## Decision
1. **Default-Deny Kosher Allowlist (`lib/domain/kosher-allowlist.ts`):**
   - When `level === "kosher"`, `deriveEffectiveDnsFilter` sets `allowlistOnly: true` and populates `allowedDomains` with curated Israeli Kosher Essentials (WhatsApp, Waze, Banks, Bit/PayBox, Health Funds, Gov.il, Public Transport, Gmail/Docs/Calendar, Shomer+ recovery) plus `customAllowlist`.
   - Explicit `blockedDomains` (such as `encrypted-tbn0..3.gstatic.com`, `channels.whatsapp.com`, `youtube.com`) take precedence over broader parent allowlist entries (such as `gstatic.com` or `whatsapp.com`), while exact-host `customAllowlist` overrides blocks.
   - Enforced identically in Web DoH (`/api/doh/[token]`) and Android `DnsPacketProcessor.shouldBlockDomain(..., allowlistOnly = true)`.
2. **Open-Source Community Blocklist Feeds (`lib/domain/community-lists.ts`):**
   - Register verified `$0` community DNS feeds (HaGeZi Multi-Normal, NSFW, Gambling, Threat Intelligence, DoH/VPN Bypass) for transparent attribution and automated list enrichment without manual curation.
3. **Dashboard Live Domain & Service Search (`PolicyDomainSearch`):**
   - Users can search any domain or service name in the Dashboard, see immediately whether it is Blocked or Allowed under their active policy (including Default-Deny mode), and allow or block it in 1 click.

## Consequences
- Kosher mode now blocks 100% of unapproved internet domains (including Shein, uncategorized video/shopping/news sites) while keeping essential daily Israeli tools working seamlessly.
- Full WhatsApp Channel Guard (`shomer-release.apk`) is surfaced directly in the Dashboard alongside `shomer-standard.apk`.
