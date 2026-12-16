/**
 * Pure Domain Module: Verified Open-Source Community Blocklist Feeds Registry (ADR-0020).
 *
 * Documents and exposes the free ($0), community-maintained DNS blocklist sources
 * (HaGeZi, OISD, StevenBlack) used alongside Cloudflare Family / AdGuard Family /
 * CleanBrowsing Family upstream resolvers so Shomer+ stays 100% up-to-date without
 * manual per-domain curation.
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export interface CommunityBlocklistFeed {
  id: string;
  nameHe: string;
  nameEn: string;
  maintainer: string;
  category: "adult" | "gambling" | "malware" | "bypass" | "ads_trackers";
  approxDomains: string;
  sourceUrl: string;
  license: string;
}

export const COMMUNITY_BLOCKLIST_FEEDS: readonly CommunityBlocklistFeed[] = [
  {
    id: "hagezi_nsfw",
    nameHe: "מאגר חסימת תכנים למבוגרים (HaGeZi NSFW)",
    nameEn: "HaGeZi NSFW / Adult Blocklist",
    maintainer: "HaGeZi (Open Source)",
    category: "adult",
    approxDomains: "100,000+",
    sourceUrl: "https://github.com/hagezi/dns-blocklists",
    license: "GPL-3.0",
  },
  {
    id: "hagezi_gambling",
    nameHe: "מאגר חסימת הימורים (HaGeZi Gambling)",
    nameEn: "HaGeZi Gambling Blocklist",
    maintainer: "HaGeZi (Open Source)",
    category: "gambling",
    approxDomains: "50,000+",
    sourceUrl: "https://github.com/hagezi/dns-blocklists",
    license: "GPL-3.0",
  },
  {
    id: "hagezi_tif",
    nameHe: "מאגר נוזקות, פישינג והונאות (HaGeZi TIF)",
    nameEn: "HaGeZi Threat Intelligence Feeds",
    maintainer: "HaGeZi (Open Source)",
    category: "malware",
    approxDomains: "500,000+",
    sourceUrl: "https://github.com/hagezi/dns-blocklists",
    license: "GPL-3.0",
  },
  {
    id: "hagezi_doh_vpn_bypass",
    nameHe: "מאגר מניעת עקיפה (DoH / VPN / Proxy)",
    nameEn: "HaGeZi Encrypted DNS & VPN Bypass",
    maintainer: "HaGeZi (Open Source)",
    category: "bypass",
    approxDomains: "15,000+",
    sourceUrl: "https://github.com/hagezi/dns-blocklists",
    license: "GPL-3.0",
  },
  {
    id: "oisd_big",
    nameHe: "מאגר פרסומות, מעקב ואתרים זדוניים (OISD)",
    nameEn: "OISD Ads, Trackers & Malware",
    maintainer: "OISD Community",
    category: "ads_trackers",
    approxDomains: "250,000+",
    sourceUrl: "https://oisd.nl",
    license: "Free / Open",
  },
] as const;
