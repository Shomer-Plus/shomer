/**
 * Pure Domain Module: Effective DNS Blocklist, SafeSearch & Anti-Bypass Derivation.
 *
 * Translates a device's high-level protection policy (level, enabledCategories,
 * blockGoogleImages, enforceSafeSearch, schedules, customBlocklist, customAllowlist)
 * into a deterministic, deduplicated DNS enforcement payload for Android/Windows/Linux
 * while strictly honoring the Shomer+ Emergency Allowlist invariant.
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

import {
  isShomerCriticalDomain,
  SHOMER_ALWAYS_ACCESSIBLE_DOMAINS,
} from "./emergency-allowlist";
import { KOSHER_ESSENTIAL_ALLOWLIST } from "./kosher-allowlist";
import {
  GOOGLE_NO_IMAGES_DOMAINS,
  KOSHERTUBE_DOMAINS,
  UNFILTERED_SEARCH_ENGINE_DOMAINS,
} from "./protection-profiles";
import { isScheduleActiveAt, type ScheduleRule } from "./schedules";
import {
  CATALOG_CATEGORY_DOMAINS,
  levelBaselineCategories,
  normalizeServiceIds,
  resolveCatalogDomains,
  SERVICES_BY_ID,
  UPSTREAM_DNS_PROFILES,
} from "./services-catalog";

export interface EffectiveBlocklistInput {
  level?: string;
  enabledCategories?: string[];
  blockedServices?: string[];
  /**
   * Services the parent explicitly allowed. Golden Rule: ALL of their domains are removed from
   * blockedDomains and added to explicitAllowedDomains — even on kosher / strict / family levels.
   */
  allowedServices?: string[];
  blockGoogleImages?: boolean;
  enforceSafeSearch?: boolean;
  allowKosherTube?: boolean;
  customBlocklist?: string[];
  customAllowlist?: string[];
  schedules?: ScheduleRule[];
}

export interface EffectiveDnsFilter {
  blockedDomains: string[];
  allowedDomains: string[];
  /** Explicit user/emergency overrides only (excludes broad KOSHER_ESSENTIAL_ALLOWLIST parents like google.com). */
  explicitAllowedDomains: string[];
  upstreamDns: string[];
  upstreamDohUrls: string[];
  enforceSafeSearch: boolean;
  fullLockActive: boolean;
  /** When true (Kosher Business / Full Lock), EVERY domain not in allowedDomains is blocked by default. */
  allowlistOnly: boolean;
}

/**
 * Always-blocked DoH canary & public DoH bootstrap domains so browsers (Chrome, Firefox,
 * Safari iCloud Private Relay) fall back cleanly to our local DNS VPN instead of bypassing it.
 * Note: We intentionally do NOT include `family.cloudflare-dns.com`.
 */
export const DOH_BYPASS_DOMAINS: readonly string[] = [
  "use-application-dns.net",
  "mask.icloud.com",
  "mask-h2.icloud.com",
  "canary.mask.apple-dns.net",
  "dns.google",
  "dns.google.com",
  "cloudflare-dns.com",
  "mozilla.cloudflare-dns.com",
  "chrome.cloudflare-dns.com",
  "one.one.one.one",
  "dns.quad9.net",
  "doh.opendns.com",
  "dns.nextdns.io",
  "dns.adguard.com",
  "dns.adguard-dns.com",
  "doh.cleanbrowsing.org",
  "dns.mullvad.net",
  "sky.rethinkdns.com",
  "max.rethinkdns.com",
  "basic.rethinkdns.com",
  "dns.controld.com",
  "freedns.controld.com",
  "doh.dns.sb",
  "doh.libredns.gr",
  "dns.yandex.ru",
] as const;

export const CATEGORY_DOMAINS: Readonly<Record<string, readonly string[]>> =
  CATALOG_CATEGORY_DOMAINS;

function normalizeDomain(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split("?")[0]
    .split("#")[0]
    .replace(/\.+$/, "")
    .trim();
  if (!cleaned || !cleaned.includes(".") || cleaned.length > 253) {
    return null;
  }
  return cleaned;
}

function isDomainOrSubdomain(domain: string, candidate: string): boolean {
  return domain === candidate || domain.endsWith(`.${candidate}`);
}

export function deriveEffectiveDnsFilter(
  policy: EffectiveBlocklistInput,
  now: Date = new Date()
): EffectiveDnsFilter {
  const level = (policy.level ?? "family").toLowerCase();
  const categories = new Set(
    (policy.enabledCategories ?? []).map((c) => c.trim().toLowerCase())
  );

  // Enforce level baselines even if enabledCategories was omitted on legacy rows
  // ADR-0023: ads_trackers (sponsored results, Google Shopping ads, native clickbait) is ON by default on all levels
  for (const cat of levelBaselineCategories(level)) {
    categories.add(cat);
  }

  // Evaluate Quiet Hours / Study Focus / Shabbat schedules live
  let fullLockActive = false;
  for (const rule of policy.schedules ?? []) {
    if (isScheduleActiveAt(rule, now)) {
      if (rule.mode === "block_social") {
        categories.add("social");
        categories.add("video");
      } else if (rule.mode === "strict_focus") {
        categories.add("social");
        categories.add("video");
        categories.add("gaming");
      } else if (rule.mode === "full_lock") {
        fullLockActive = true;
        categories.add("social");
        categories.add("video");
        categories.add("gaming");
        categories.add("dating");
        categories.add("bypass");
      }
    }
  }

  const allowlistOnly = level === "kosher" || fullLockActive;

  // Explicit user/emergency overrides that take precedence over category blocks
  const explicitOverrideAllowSet = new Set<string>();
  for (const d of SHOMER_ALWAYS_ACCESSIBLE_DOMAINS) {
    const n = normalizeDomain(d);
    if (n) explicitOverrideAllowSet.add(n);
  }
  if (policy.allowKosherTube) {
    for (const d of KOSHERTUBE_DOMAINS) {
      const n = normalizeDomain(d);
      if (n) explicitOverrideAllowSet.add(n);
    }
  }
  for (const d of policy.customAllowlist ?? []) {
    const n = normalizeDomain(d);
    if (n) explicitOverrideAllowSet.add(n);
  }
  // Golden Rule: every domain of an explicitly allowed service is an explicit override
  for (const svcId of normalizeServiceIds(policy.allowedServices)) {
    for (const d of SERVICES_BY_ID[svcId].domains) {
      const n = normalizeDomain(d);
      if (n) explicitOverrideAllowSet.add(n);
    }
  }

  const allowedSet = new Set<string>(explicitOverrideAllowSet);
  if (allowlistOnly) {
    for (const d of KOSHER_ESSENTIAL_ALLOWLIST) {
      const n = normalizeDomain(d);
      if (n) allowedSet.add(n);
    }
  }

  const blockedSet = new Set<string>();
  // Always block public DoH canary/bootstrap domains so browsers cannot bypass our local DNS
  for (const d of DOH_BYPASS_DOMAINS) {
    const n = normalizeDomain(d);
    if (n) blockedSet.add(n);
  }

  for (const d of resolveCatalogDomains({
    enabledCategories: categories,
    blockedServices: policy.blockedServices ?? [],
  })) {
    const n = normalizeDomain(d);
    if (n) blockedSet.add(n);
  }

  if (policy.blockGoogleImages) {
    for (const d of GOOGLE_NO_IMAGES_DOMAINS) {
      const n = normalizeDomain(d);
      if (n) blockedSet.add(n);
    }
  }

  // Block unfiltered alternative search engines (e.g. Yandex, which ignores SafeSearch VIPs) in kosher/strict/family
  if ((level === "kosher" || level === "strict" || level === "family") && (policy.enforceSafeSearch ?? true)) {
    for (const d of UNFILTERED_SEARCH_ENGINE_DOMAINS) {
      const n = normalizeDomain(d);
      if (n) blockedSet.add(n);
    }
  }

  for (const d of policy.customBlocklist ?? []) {
    const n = normalizeDomain(d);
    if (n) blockedSet.add(n);
  }

  // Protective floor: ad/tracker, adult, DoH-bypass and Google-Images sub-blocks are only lifted by an
  // EXACT explicit allow — allowing a parent (youtube.com, google.com) never re-opens ads.youtube.com,
  // dns.google.com or images.google.com.
  const protectiveFloor = new Set<string>();
  for (const d of [
    ...CATALOG_CATEGORY_DOMAINS.ads_trackers,
    ...CATALOG_CATEGORY_DOMAINS.adult,
    ...DOH_BYPASS_DOMAINS,
    ...(policy.blockGoogleImages ? GOOGLE_NO_IMAGES_DOMAINS : []),
  ]) {
    const n = normalizeDomain(d);
    if (n) protectiveFloor.add(n);
  }

  // Subtract ONLY explicit overrides (customAllowlist, allowedServices, KosherTube, Shomer+ critical
  // recovery) so broad Kosher allowlist parents (like google.com / whatsapp.com) NEVER strip
  // specific sub-blocks (like images.google.com, encrypted-tbn0.gstatic.com, channels.whatsapp.com).
  const explicitOverrideList = Array.from(explicitOverrideAllowSet);
  const allowedList = Array.from(allowedSet);
  const blockedDomains = Array.from(blockedSet).filter((domain) => {
    if (isShomerCriticalDomain(domain)) return false;
    if (explicitOverrideAllowSet.has(domain)) return false;
    if (protectiveFloor.has(domain)) return true;
    for (const allowed of explicitOverrideList) {
      if (isDomainOrSubdomain(domain, allowed)) return false;
    }
    return true;
  });

  // Upstream DNS: NEVER fail open to unfiltered 9.9.9.9!
  // Cloudflare Family (1.1.1.3) -> AdGuard Family (94.140.14.15) -> CleanBrowsing Family (185.228.168.168)
  const upstreamProfile = categories.has("adult")
    ? UPSTREAM_DNS_PROFILES.family
    : UPSTREAM_DNS_PROFILES.security;

  return {
    blockedDomains: blockedDomains.sort(),
    allowedDomains: allowedList.sort(),
    explicitAllowedDomains: explicitOverrideList.sort(),
    upstreamDns: [...upstreamProfile.ipv4],
    upstreamDohUrls: [...upstreamProfile.dohUrls],
    enforceSafeSearch: policy.enforceSafeSearch ?? true,
    fullLockActive,
    allowlistOnly,
  };
}

export interface DomainDecision {
  blocked: boolean;
  reason: "critical_allow" | "explicit_block" | "allowlist_match" | "default_deny" | "allowed";
}

/**
 * Pure deterministic evaluator matching Android DnsPacketProcessor & RFC 8484 DoH.
 * Used by both /api/doh/[token] and the Dashboard Live Domain Search UI.
 */
export function evaluateDomainAgainstFilter(
  rawDomain: string,
  filter: Pick<EffectiveDnsFilter, "blockedDomains" | "allowedDomains" | "allowlistOnly"> &
    Partial<Pick<EffectiveDnsFilter, "explicitAllowedDomains">>
): DomainDecision {
  const clean = normalizeDomain(rawDomain);
  if (!clean) return { blocked: false, reason: "allowed" };
  if (isShomerCriticalDomain(clean)) {
    return { blocked: false, reason: "critical_allow" };
  }
  // Most-specific rule wins; a tie goes to the explicit allow ("Explicit User Allow ALWAYS Wins").
  let longestBlock = -1;
  for (const b of filter.blockedDomains) {
    if (b.length > longestBlock && isDomainOrSubdomain(clean, b)) {
      longestBlock = b.length;
    }
  }
  let longestExplicitAllow = -1;
  for (const a of filter.explicitAllowedDomains ?? []) {
    if (a.length > longestExplicitAllow && isDomainOrSubdomain(clean, a)) {
      longestExplicitAllow = a.length;
    }
  }
  if (longestExplicitAllow >= 0 && longestExplicitAllow >= longestBlock) {
    return { blocked: false, reason: "allowlist_match" };
  }
  if (longestBlock >= 0) {
    return { blocked: true, reason: "explicit_block" };
  }
  if (filter.allowlistOnly) {
    for (const a of filter.allowedDomains) {
      if (isDomainOrSubdomain(clean, a)) {
        return { blocked: false, reason: "allowlist_match" };
      }
    }
    return { blocked: true, reason: "default_deny" };
  }
  return { blocked: false, reason: "allowed" };
}
