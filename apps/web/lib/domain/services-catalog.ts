/**
 * Pure Domain Module: Granular 16-Service & 10-Category Blocklist Catalog (ADR-0016).
 *
 * Provides individually toggleable consumer services (with complete multi-CDN,
 * short-link, and mobile API domains), 10 protection categories, and dynamic
 * family-safe upstream DNS/DoH failover profiles.
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

import { STANDARD_YOUTUBE_DOMAINS } from "./protection-profiles";

export type ServiceId =
  | "tiktok"
  | "instagram"
  | "facebook"
  | "youtube"
  | "snapchat"
  | "x_twitter"
  | "reddit"
  | "telegram"
  | "discord"
  | "twitch"
  | "netflix"
  | "roblox"
  | "chatgpt_ai"
  | "spotify"
  | "pinterest"
  | "whatsapp_channels"
  | "shein";

export type CategoryId =
  | "adult"
  | "gambling"
  | "social"
  | "video"
  | "gaming"
  | "dating"
  | "bypass"
  | "ai_chat"
  | "news_gossip"
  | "ads_trackers";

export interface ServiceDefinition {
  id: ServiceId;
  category: CategoryId;
  nameHe: string;
  nameEn: string;
  domains: readonly string[];
}

export const SERVICES_CATALOG: readonly ServiceDefinition[] = [
  {
    id: "tiktok",
    category: "social",
    nameHe: "טיקטוק",
    nameEn: "TikTok",
    domains: [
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
    ],
  },
  {
    id: "instagram",
    category: "social",
    nameHe: "אינסטגרם",
    nameEn: "Instagram",
    domains: [
      "instagram.com",
      "cdninstagram.com",
      "ig.me",
      "instagr.am",
      "igcdn.com",
      "threads.net",
    ],
  },
  {
    id: "facebook",
    category: "social",
    nameHe: "פייסבוק ומסנג'ר",
    nameEn: "Facebook & Messenger",
    domains: [
      "facebook.com",
      "fb.com",
      "fb.me",
      "fb.watch",
      "fbcdn.net",
      "fbsbx.com",
      "messenger.com",
      "m.me",
    ],
  },
  {
    id: "youtube",
    category: "video",
    nameHe: "יוטיוב",
    nameEn: "YouTube",
    domains: [
      ...STANDARD_YOUTUBE_DOMAINS,
      "youtubei.googleapis.com",
      "youtube.googleapis.com",
      "yt.be",
      "googlevideo.com",
      "ytimg.com",
      "yt3.ggpht.com",
    ],
  },
  {
    id: "snapchat",
    category: "social",
    nameHe: "סנאפצ'ט",
    nameEn: "Snapchat",
    domains: [
      "snapchat.com",
      "snap.com",
      "snapkit.com",
      "sc-cdn.net",
      "bitmoji.com",
    ],
  },
  {
    id: "x_twitter",
    category: "social",
    nameHe: "X (טוויטר)",
    nameEn: "X (Twitter)",
    domains: [
      "twitter.com",
      "x.com",
      "t.co",
      "twimg.com",
      "grok.com",
    ],
  },
  {
    id: "reddit",
    category: "social",
    nameHe: "רדיט",
    nameEn: "Reddit",
    domains: [
      "reddit.com",
      "redd.it",
      "redditmedia.com",
      "redditstatic.com",
    ],
  },
  {
    id: "telegram",
    category: "social",
    nameHe: "טלגרם",
    nameEn: "Telegram",
    domains: [
      "t.me",
      "tx.me",
      "telegram.org",
      "telegram.me",
      "telesco.pe",
      "cdn-telegram.org",
    ],
  },
  {
    id: "discord",
    category: "social",
    nameHe: "דיסקורד",
    nameEn: "Discord",
    domains: [
      "discord.com",
      "discord.gg",
      "discordapp.com",
      "discordapp.net",
    ],
  },
  {
    id: "twitch",
    category: "video",
    nameHe: "טוויץ' ולייב",
    nameEn: "Twitch & Kick",
    domains: [
      "twitch.tv",
      "ttvnw.net",
      "jtvnw.net",
      "kick.com",
    ],
  },
  {
    id: "netflix",
    category: "video",
    nameHe: "נטפליקס וסטרימינג",
    nameEn: "Netflix & Streaming",
    domains: [
      "netflix.com",
      "nflxvideo.net",
      "nflximg.net",
      "nflxext.com",
      "disneyplus.com",
      "hulu.com",
      "primevideo.com",
    ],
  },
  {
    id: "roblox",
    category: "gaming",
    nameHe: "רובלוקס",
    nameEn: "Roblox",
    domains: [
      "roblox.com",
      "rbx.com",
      "rbxcdn.com",
    ],
  },
  {
    id: "chatgpt_ai",
    category: "ai_chat",
    nameHe: "צ'אטבוטים AI",
    nameEn: "AI Chatbots",
    domains: [
      "character.ai",
      "beta.character.ai",
      "c.ai",
      "chai-research.com",
      "replika.com",
      "replika.ai",
      "poe.com",
      "janitorai.com",
      "spicychat.ai",
      "candy.ai",
      "crushon.ai",
      "chatgpt.com",
      "chat.openai.com",
    ],
  },
  {
    id: "spotify",
    category: "video",
    nameHe: "ספוטיפיי",
    nameEn: "Spotify",
    domains: [
      "spotify.com",
      "scdn.co",
      "spoti.fi",
    ],
  },
  {
    id: "pinterest",
    category: "social",
    nameHe: "פינטרסט",
    nameEn: "Pinterest",
    domains: [
      "pinterest.com",
      "pinimg.com",
      "pin.it",
    ],
  },
  {
    id: "whatsapp_channels",
    category: "social",
    nameHe: "ערוצי וואטסאפ (לינקים)",
    nameEn: "WhatsApp Channel Links",
    domains: [
      "whatsapp.com/channel",
      "channels.whatsapp.com",
    ],
  },
  {
    id: "shein",
    category: "news_gossip",
    nameHe: "שיין (Shein)",
    nameEn: "Shein",
    domains: [
      "shein.com",
      "il.shein.com",
      "m.shein.com",
      "us.shein.com",
      "sheincdn.com",
      "ltwebstatic.com",
      "shein.co.uk",
    ],
  },
] as const;

export const SERVICES_BY_ID: Readonly<Record<ServiceId, ServiceDefinition>> =
  SERVICES_CATALOG.reduce(
    (acc, svc) => {
      acc[svc.id] = svc;
      return acc;
    },
    {} as Record<ServiceId, ServiceDefinition>
  );

export const VALID_SERVICE_IDS: ReadonlySet<string> = new Set(
  SERVICES_CATALOG.map((s) => s.id)
);

export function isValidServiceId(value: unknown): value is ServiceId {
  return typeof value === "string" && VALID_SERVICE_IDS.has(value);
}

/**
 * Full 10-category domain catalog.
 * Services belonging to a category are automatically included when that category is enabled.
 */
export const CATALOG_CATEGORY_DOMAINS: Readonly<Record<CategoryId, readonly string[]>> = {
  social: [
    ...SERVICES_BY_ID.tiktok.domains,
    ...SERVICES_BY_ID.instagram.domains,
    ...SERVICES_BY_ID.facebook.domains,
    ...SERVICES_BY_ID.snapchat.domains,
    ...SERVICES_BY_ID.x_twitter.domains,
    ...SERVICES_BY_ID.reddit.domains,
    ...SERVICES_BY_ID.telegram.domains,
    ...SERVICES_BY_ID.discord.domains,
    ...SERVICES_BY_ID.pinterest.domains,
    "tumblr.com",
    "bsky.app",
    "bsky.social",
    "9gag.com",
    "4chan.org",
    "4cdn.org",
    "imgur.com",
    "likee.video",
    "kwai.com",
  ],
  video: [
    ...SERVICES_BY_ID.youtube.domains,
    ...SERVICES_BY_ID.twitch.domains,
    ...SERVICES_BY_ID.netflix.domains,
    "vimeo.com",
    "dailymotion.com",
    "rumble.com",
    "bitchute.com",
    "odysee.com",
  ],
  gaming: [
    ...SERVICES_BY_ID.roblox.domains,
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
    "jdate.com",
    "match.com",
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
  ai_chat: [
    ...SERVICES_BY_ID.chatgpt_ai.domains,
  ],
  news_gossip: [
    "tmz.com",
    "dailymail.co.uk",
    "thesun.co.uk",
    "nypost.com",
    "pagesix.com",
    "buzzfeed.com",
    "mako.co.il",
    "walla.co.il",
    "ynet.co.il",
    "pplus.ynet.co.il",
    "tmi.maariv.co.il",
  ],
  ads_trackers: [
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "adservice.google.com",
    "taboola.com",
    "outbrain.com",
    "criteo.com",
    "adnxs.com",
    "pubmatic.com",
    "rubiconproject.com",
    "popads.net",
    "propellerads.com",
    "exoclick.com",
    "juicyads.com",
    "trafficjunky.com",
  ],
};

export interface UpstreamDnsProfile {
  ipv4: readonly string[];
  dohUrls: readonly string[];
}

/**
 * Upstream DNS profiles — NEVER fail open to unfiltered 9.9.9.9 or 8.8.8.8.
 */
export const UPSTREAM_DNS_PROFILES: Readonly<{
  family: UpstreamDnsProfile;
  security: UpstreamDnsProfile;
}> = {
  family: {
    ipv4: ["1.1.1.3", "94.140.14.15", "185.228.168.168"],
    dohUrls: [
      "https://family.cloudflare-dns.com/dns-query",
      "https://family.adguard-dns.com/dns-query",
      "https://doh.cleanbrowsing.org/doh/family-filter/",
    ],
  },
  security: {
    ipv4: ["1.1.1.2", "1.0.0.2", "94.140.14.14"],
    dohUrls: [
      "https://security.cloudflare-dns.com/dns-query",
      "https://dns.adguard-dns.com/dns-query",
    ],
  },
};

export function resolveCatalogDomains(input: {
  enabledCategories?: Iterable<string>;
  blockedServices?: Iterable<string>;
}): string[] {
  const domains = new Set<string>();
  const categoryRecord = CATALOG_CATEGORY_DOMAINS as Readonly<Record<string, readonly string[]>>;

  if (input.enabledCategories) {
    for (const rawCat of input.enabledCategories) {
      const cat = rawCat.trim().toLowerCase();
      const list = categoryRecord[cat];
      if (list) {
        for (const d of list) {
          domains.add(d);
        }
      }
    }
  }

  if (input.blockedServices) {
    for (const rawSvc of input.blockedServices) {
      const svcId = rawSvc.trim().toLowerCase();
      if (isValidServiceId(svcId)) {
        for (const d of SERVICES_BY_ID[svcId].domains) {
          domains.add(d);
        }
      }
    }
  }

  return Array.from(domains);
}
