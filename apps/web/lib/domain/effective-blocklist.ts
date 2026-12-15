/**
 * Pure Domain Module: Effective DNS Blocklist & Allowlist Derivation.
 *
 * Translates a device's high-level protection policy (level, enabledCategories,
 * blockGoogleImages, customBlocklist, customAllowlist) into a deterministic,
 * deduplicated list of domains for on-device DNS enforcement (Android VPN,
 * Windows DNS proxy, etc.) while strictly honoring the Shomer+ Emergency
 * Allowlist invariant (never blocking Shomer+ recovery/control domains).
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

import {
  isShomerCriticalDomain,
  SHOMER_ALWAYS_ACCESSIBLE_DOMAINS,
} from "./emergency-allowlist";
import {
  GOOGLE_NO_IMAGES_DOMAINS,
  KOSHERTUBE_DOMAINS,
  STANDARD_YOUTUBE_DOMAINS,
} from "./protection-profiles";

export interface EffectiveBlocklistInput {
  level?: string;
  enabledCategories?: string[];
  blockGoogleImages?: boolean;
  allowKosherTube?: boolean;
  customBlocklist?: string[];
  customAllowlist?: string[];
}

export interface EffectiveDnsFilter {
  blockedDomains: string[];
  allowedDomains: string[];
  upstreamDns: string[];
}

export const CATEGORY_DOMAINS: Readonly<Record<string, readonly string[]>> = {
  social: [
    "tiktok.com",
    "tiktokv.com",
    "tiktokcdn.com",
    "tiktokcdn-us.com",
    "musical.ly",
    "byteoversea.com",
    "instagram.com",
    "cdninstagram.com",
    "facebook.com",
    "fbcdn.net",
    "fbsbx.com",
    "threads.net",
    "twitter.com",
    "x.com",
    "twimg.com",
    "snapchat.com",
    "sc-cdn.net",
    "reddit.com",
    "redd.it",
    "pinterest.com",
    "tumblr.com",
    "t.me",
    "telegram.org",
    "telegram.me",
    "discord.com",
    "discord.gg",
  ],
  video: [
    ...STANDARD_YOUTUBE_DOMAINS,
    "googlevideo.com",
    "ytimg.com",
    "yt3.ggpht.com",
    "vimeo.com",
    "dailymotion.com",
    "twitch.tv",
    "ttvnw.net",
    "netflix.com",
    "nflxvideo.net",
  ],
  gaming: [
    "roblox.com",
    "rbxcdn.com",
    "steampowered.com",
    "steamcommunity.com",
    "epicgames.com",
    "ea.com",
    "minecraft.net",
    "poki.com",
    "crazygames.com",
    "miniclip.com",
    "friv.com",
  ],
  gambling: [
    "bet365.com",
    "888casino.com",
    "pokerstars.com",
    "draftkings.com",
    "fanduel.com",
    "williamhill.com",
    "winner.co.il",
  ],
  adult: [
    "pornhub.com",
    "xvideos.com",
    "xnxx.com",
    "xhamster.com",
    "redtube.com",
    "youporn.com",
    "onlyfans.com",
    "chaturbate.com",
    "stripchat.com",
  ],
  dating: [
    "tinder.com",
    "bumble.com",
    "hinge.co",
    "okcupid.com",
    "grindr.com",
    "badoo.com",
  ],
};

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
  policy: EffectiveBlocklistInput
): EffectiveDnsFilter {
  const level = (policy.level ?? "family").toLowerCase();
  const categories = new Set(
    (policy.enabledCategories ?? []).map((c) => c.trim().toLowerCase())
  );

  // Enforce level defaults even if enabledCategories was omitted on legacy rows
  if (level === "kosher") {
    categories.add("adult");
    categories.add("gambling");
    categories.add("social");
    categories.add("video");
  } else if (level === "strict") {
    categories.add("adult");
    categories.add("gambling");
    categories.add("social");
    categories.add("video");
    categories.add("gaming");
  } else if (level === "family") {
    categories.add("adult");
    categories.add("gambling");
  }

  const allowedSet = new Set<string>();
  for (const d of SHOMER_ALWAYS_ACCESSIBLE_DOMAINS) {
    const n = normalizeDomain(d);
    if (n) allowedSet.add(n);
  }
  if (policy.allowKosherTube) {
    for (const d of KOSHERTUBE_DOMAINS) {
      const n = normalizeDomain(d);
      if (n) allowedSet.add(n);
    }
  }
  for (const d of policy.customAllowlist ?? []) {
    const n = normalizeDomain(d);
    if (n) allowedSet.add(n);
  }

  const blockedSet = new Set<string>();
  for (const cat of categories) {
    const catDomains = CATEGORY_DOMAINS[cat];
    if (catDomains) {
      for (const d of catDomains) {
        const n = normalizeDomain(d);
        if (n) blockedSet.add(n);
      }
    }
  }

  if (policy.blockGoogleImages) {
    for (const d of GOOGLE_NO_IMAGES_DOMAINS) {
      const n = normalizeDomain(d);
      if (n) blockedSet.add(n);
    }
  }

  for (const d of policy.customBlocklist ?? []) {
    const n = normalizeDomain(d);
    if (n) blockedSet.add(n);
  }

  // Remove any domain covered by customAllowlist or Shomer+ Always-Accessible Emergency Allowlist
  const allowedList = Array.from(allowedSet);
  const blockedDomains = Array.from(blockedSet).filter((domain) => {
    if (isShomerCriticalDomain(domain)) return false;
    for (const allowed of allowedList) {
      if (isDomainOrSubdomain(domain, allowed)) return false;
    }
    return true;
  });

  // Upstream DNS: Cloudflare Family (1.1.1.3 / 1.0.0.3) for adult+malware baseline,
  // or Cloudflare Security (1.1.1.2 / 1.0.0.2) for basic level
  const upstreamDns =
    level === "basic"
      ? ["1.1.1.2", "1.0.0.2", "9.9.9.9"]
      : ["1.1.1.3", "1.0.0.3", "9.9.9.9"];

  return {
    blockedDomains: blockedDomains.sort(),
    allowedDomains: allowedList.sort(),
    upstreamDns,
  };
}
