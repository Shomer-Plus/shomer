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
import {
  GOOGLE_NO_IMAGES_DOMAINS,
  KOSHERTUBE_DOMAINS,
  STANDARD_YOUTUBE_DOMAINS,
} from "./protection-profiles";
import { isScheduleActiveAt, type ScheduleRule } from "./schedules";

export interface EffectiveBlocklistInput {
  level?: string;
  enabledCategories?: string[];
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
  upstreamDns: string[];
  enforceSafeSearch: boolean;
  fullLockActive: boolean;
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
] as const;

export const CATEGORY_DOMAINS: Readonly<Record<string, readonly string[]>> = {
  social: [
    // TikTok (web, mobile API, short links, CDNs)
    "tiktok.com",
    "vm.tiktok.com",
    "vt.tiktok.com",
    "tiktokv.com",
    "tiktokv.us",
    "tiktokv.eu",
    "tiktokw.us",
    "tiktokw.eu",
    "tiktokcdn.com",
    "tiktokcdn-us.com",
    "tiktokcdn-eu.com",
    "tiktokcdn.net",
    "ttwstatic.com",
    "musical.ly",
    "byteoversea.com",
    "bytedance.com",
    "ibytedtos.com",
    "ibyteimg.com",
    "byteimg.com",
    // Instagram & Meta
    "instagram.com",
    "cdninstagram.com",
    "ig.me",
    "instagr.am",
    "igcdn.com",
    "facebook.com",
    "fb.com",
    "fb.me",
    "fb.watch",
    "fbcdn.net",
    "fbsbx.com",
    "messenger.com",
    "m.me",
    "threads.net",
    // X / Twitter
    "twitter.com",
    "x.com",
    "t.co",
    "twimg.com",
    "grok.com",
    // Snapchat
    "snapchat.com",
    "snap.com",
    "snapkit.com",
    "sc-cdn.net",
    "bitmoji.com",
    // Reddit / Pinterest / Tumblr / Bluesky / 9GAG / 4chan
    "reddit.com",
    "redd.it",
    "redditmedia.com",
    "redditstatic.com",
    "pinterest.com",
    "tumblr.com",
    "bsky.app",
    "bsky.social",
    "9gag.com",
    "4chan.org",
    "4cdn.org",
    "imgur.com",
    "likee.video",
    "kwai.com",
    // Telegram & Discord
    "t.me",
    "tx.me",
    "telegram.org",
    "telegram.me",
    "telesco.pe",
    "cdn-telegram.org",
    "discord.com",
    "discord.gg",
    "discordapp.com",
    "discordapp.net",
  ],
  video: [
    ...STANDARD_YOUTUBE_DOMAINS,
    "youtubei.googleapis.com",
    "youtube.googleapis.com",
    "yt.be",
    "googlevideo.com",
    "ytimg.com",
    "yt3.ggpht.com",
    "vimeo.com",
    "dailymotion.com",
    "twitch.tv",
    "ttvnw.net",
    "kick.com",
    "rumble.com",
    "bitchute.com",
    "odysee.com",
    "netflix.com",
    "nflxvideo.net",
    "disneyplus.com",
    "hulu.com",
    "primevideo.com",
  ],
  gaming: [
    "roblox.com",
    "rbx.com",
    "rbxcdn.com",
    "steampowered.com",
    "steamcommunity.com",
    "epicgames.com",
    "fortnite.com",
    "riotgames.com",
    "leagueoflegends.com",
    "valorant.com",
    "ea.com",
    "blizzard.com",
    "battle.net",
    "minecraft.net",
    "poki.com",
    "crazygames.com",
    "miniclip.com",
    "friv.com",
    "y8.com",
    "coolmathgames.com",
    "agar.io",
    "slither.io",
    "krunker.io",
  ],
  gambling: [
    "bet365.com",
    "888casino.com",
    "888sport.com",
    "pokerstars.com",
    "draftkings.com",
    "fanduel.com",
    "williamhill.com",
    "betway.com",
    "unibet.com",
    "stake.com",
    "winner.co.il",
  ],
  adult: [
    "pornhub.com",
    "xvideos.com",
    "xvideos2.com",
    "xvideos3.com",
    "xnxx.com",
    "xnxx2.com",
    "xhamster.com",
    "redtube.com",
    "youporn.com",
    "spankbang.com",
    "eporner.com",
    "tnaflix.com",
    "tube8.com",
    "beeg.com",
    "onlyfans.com",
    "fansly.com",
    "chaturbate.com",
    "stripchat.com",
    "camsoda.com",
    "bongacams.com",
    "livejasmin.com",
    "myfreecams.com",
    "rule34.xxx",
    "nhentai.net",
    "erome.com",
    "sex.com",
    "porn.com",
    "xxx.com",
    "brazzers.com",
  ],
  dating: [
    "tinder.com",
    "bumble.com",
    "hinge.co",
    "okcupid.com",
    "grindr.com",
    "badoo.com",
  ],
  bypass: [
    "croxyproxy.com",
    "proxysite.com",
    "hide.me",
    "kproxy.com",
    "blockaway.net",
    "plainproxies.com",
    "hidester.com",
    "12ft.io",
    "nordvpn.com",
    "expressvpn.com",
    "protonvpn.com",
    "surfshark.com",
    "mullvad.net",
    "cyberghostvpn.com",
    "privateinternetaccess.com",
    "windscribe.com",
    "tunnelbear.com",
    "hotspotshield.com",
    "psiphon.ca",
    "psiphon3.com",
    "ultrasurf.us",
    "torproject.org",
    "warp.plus",
    "engage.cloudflareclient.com",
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
  policy: EffectiveBlocklistInput,
  now: Date = new Date()
): EffectiveDnsFilter {
  const level = (policy.level ?? "family").toLowerCase();
  const categories = new Set(
    (policy.enabledCategories ?? []).map((c) => c.trim().toLowerCase())
  );

  // Enforce level baselines even if enabledCategories was omitted on legacy rows
  if (level === "kosher") {
    categories.add("adult");
    categories.add("gambling");
    categories.add("social");
    categories.add("video");
    categories.add("dating");
    categories.add("bypass");
  } else if (level === "strict") {
    categories.add("adult");
    categories.add("gambling");
    categories.add("social");
    categories.add("video");
    categories.add("gaming");
    categories.add("dating");
    categories.add("bypass");
  } else if (level === "family") {
    categories.add("adult");
    categories.add("gambling");
    categories.add("dating");
  } else if (level === "basic") {
    categories.add("adult");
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
  // Always block public DoH canary/bootstrap domains so browsers cannot bypass our local DNS
  for (const d of DOH_BYPASS_DOMAINS) {
    const n = normalizeDomain(d);
    if (n) blockedSet.add(n);
  }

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

  // Subtract customAllowlist & Shomer+ Always-Accessible Emergency Allowlist
  const allowedList = Array.from(allowedSet);
  const blockedDomains = Array.from(blockedSet).filter((domain) => {
    if (isShomerCriticalDomain(domain)) return false;
    for (const allowed of allowedList) {
      if (isDomainOrSubdomain(domain, allowed)) return false;
    }
    return true;
  });

  // Upstream DNS: NEVER fail open to unfiltered 9.9.9.9!
  // Cloudflare Family (1.1.1.3) -> AdGuard Family (94.140.14.15) -> CleanBrowsing Family (185.228.168.168)
  const upstreamDns = categories.has("adult")
    ? ["1.1.1.3", "94.140.14.15", "185.228.168.168"]
    : ["1.1.1.2", "1.0.0.2", "94.140.14.14"];

  return {
    blockedDomains: blockedDomains.sort(),
    allowedDomains: allowedList.sort(),
    upstreamDns,
    enforceSafeSearch: policy.enforceSafeSearch ?? true,
    fullLockActive,
  };
}
