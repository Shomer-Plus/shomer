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
  | "shein"
  | "news_portals"
  | "chrome_browser"
  | "play_store"
  | "gambling_betting";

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
  | "ads_trackers"
  | "app_stores";

export interface ServiceDefinition {
  id: ServiceId;
  category: CategoryId;
  nameHe: string;
  nameEn: string;
  domains: readonly string[];
  androidPackages?: readonly string[];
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
    androidPackages: [
      "com.zhiliaoapp.musically",
      "com.ss.android.ugc.trill",
      "com.zhiliaoapp.musically.go",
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
    androidPackages: [
      "com.instagram.android",
      "com.instagram.barcelona",
      "com.instagram.lite",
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
    androidPackages: [
      "com.facebook.katana",
      "com.facebook.lite",
      "com.facebook.orca",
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
      "s.ytimg.com",
      "yt3.ggpht.com",
      "yt3.googleusercontent.com",
      "jnn-pa.googleapis.com",
      "youtube-nocookie.com",
      "youtubekids.com",
      "music.youtube.com",
    ],
    androidPackages: [
      "com.google.android.youtube",
      "com.google.android.apps.youtube.kids",
      "com.google.android.apps.youtube.music",
      "app.revanced.android.youtube",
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
    androidPackages: ["com.snapchat.android"],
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
      "video.twimg.com",
      "grok.com",
    ],
    androidPackages: ["com.twitter.android", "com.twitter.android.lite"],
  },
  {
    id: "reddit",
    category: "social",
    nameHe: "רדיט",
    nameEn: "Reddit",
    domains: [
      "reddit.com",
      "redd.it",
      "v.redd.it",
      "redditmedia.com",
      "redditstatic.com",
    ],
    androidPackages: ["com.reddit.frontpage"],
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
    androidPackages: [
      "org.telegram.messenger",
      "org.telegram.messenger.web",
      "org.thunderdog.challegram",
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
    androidPackages: ["com.discord"],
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
    androidPackages: ["tv.twitch.android.app", "com.kick.mobile"],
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
      "hbomax.com",
      "max.com",
      "screenil.com",
      "13tv.co.il",
      "reshet.tv",
      "keshet-tv.com",
    ],
    androidPackages: [
      "com.netflix.mediaclient",
      "com.disney.disneyplus",
      "com.amazon.avod.thirdpartyclient",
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
    androidPackages: ["com.roblox.client"],
  },
  {
    id: "chatgpt_ai",
    category: "ai_chat",
    nameHe: "כלי AI וצ'אטבוטים (Gemini / ChatGPT)",
    nameEn: "AI Assistants & Mode (Gemini / ChatGPT)",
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
      "openai.com",
      "gemini.google.com",
      "bard.google.com",
      "aistudio.google.com",
      "notebooklm.google.com",
      "claude.ai",
      "perplexity.ai",
      "copilot.microsoft.com",
      "meta.ai",
      "grok.com",
      "x.ai",
      "deepseek.com",
      "chat.deepseek.com",
      "mistral.ai",
      "chat.mistral.ai",
      "pi.ai",
      "you.com",
      "suno.com",
      "midjourney.com",
    ],
    androidPackages: [
      "com.openai.chatgpt",
      "com.anthropic.claude",
      "com.google.android.apps.bard",
      "ai.perplexity.app.android",
      "com.microsoft.copilot",
      "ai.character.app",
      "com.poe.android",
      "com.deepseek.chat",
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
    androidPackages: ["com.spotify.music", "com.spotify.lite"],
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
    androidPackages: ["com.pinterest"],
  },
  {
    id: "whatsapp_channels",
    category: "social",
    nameHe: "ערוצי וואטסאפ (לינקים)",
    nameEn: "WhatsApp Channel Links",
    domains: [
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
    androidPackages: ["com.zzkko"],
  },
  {
    id: "news_portals",
    category: "news_gossip",
    nameHe: "חדשות ופידים (Google News / Ynet / Mako)",
    nameEn: "News & Discover Feeds",
    domains: [
      "news.google.com",
      "discover.google.com",
      "ynet.co.il",
      "mako.co.il",
      "walla.co.il",
      "n12.co.il",
      "kan.org.il",
      "haaretz.co.il",
      "israelhayom.co.il",
      "maariv.co.il",
      "rotter.net",
      "cnn.com",
      "bbc.com",
      "nytimes.com",
      "foxnews.com",
      "msn.com",
      "news.yahoo.com",
      "flipboard.com",
      "smartnews.com",
    ],
    androidPackages: [
      "com.google.android.apps.magazines",
      "com.ynet.ynet",
      "com.mako.mako",
      "il.co.walla.android",
      "com.n12.news",
      "flipboard.app",
    ],
  },
  {
    id: "chrome_browser",
    category: "bypass",
    nameHe: "חסימת דפדפנים (Chrome / Firefox / Brave)",
    nameEn: "Block Web Browsers (Chrome / Firefox / Brave)",
    domains: [
      "chromewebstore.google.com",
      "addons.mozilla.org",
      "microsoftedge.microsoft.com",
    ],
    androidPackages: [
      "com.android.chrome",
      "com.chrome.beta",
      "com.chrome.dev",
      "com.chrome.canary",
      "org.mozilla.firefox",
      "com.opera.browser",
      "com.opera.mini.native",
      "com.brave.browser",
      "com.microsoft.emmx",
      "com.sec.android.app.sbrowser",
      "com.mi.globalbrowser",
      "com.android.browser",
    ],
  },
  {
    id: "play_store",
    category: "app_stores",
    nameHe: "חנות Play וחנויות אפליקציות",
    nameEn: "Play Store & App Stores",
    domains: ["play.google.com"],
    androidPackages: [
      "com.android.vending", // Google Play Store
      "com.xiaomi.mipicks", // Xiaomi / Poco GetApps
      "com.xiaomi.market", // Xiaomi Market (CN/Global)
      "com.sec.android.app.samsungapps", // Samsung Galaxy Store
      "com.huawei.appmarket", // Huawei AppGallery
      "com.hihonor.appmarket", // Honor App Market
      "com.heytap.market", // Oppo / Realme / OnePlus App Market
      "com.amazon.venezia", // Amazon Appstore
      "org.fdroid.fdroid", // F-Droid
      "com.aurora.store", // Aurora Store
      "cm.aptoide.pt", // Aptoide
      "com.apkpure.aegon", // APKPure
    ],
  },
  {
    id: "gambling_betting",
    category: "gambling",
    nameHe: "הימורים והתערבויות (Winner / Bet365 / Poker)",
    nameEn: "Gambling & Betting (Winner / Bet365 / Poker)",
    domains: [
      // Israeli sports betting & lottery/toto
      "winner.co.il",
      "toto.org.il",
      "winnerline.co.il",
      "7xl.com",
      "ggpoker.co.il",
      // Global Tier-1 sportsbooks, poker & casinos
      "bet365.com",
      "bet365.es",
      "bet365.it",
      "bet365.gr",
      "888casino.com",
      "888sport.com",
      "888poker.com",
      "pokerstars.com",
      "pokerstars.net",
      "pokerstars.uk",
      "ggpoker.com",
      "draftkings.com",
      "fanduel.com",
      "betmgm.com",
      "caesars.com",
      "espnbet.com",
      "williamhill.com",
      "ladbrokes.com",
      "paddypower.com",
      "betfair.com",
      "betway.com",
      "unibet.com",
      "bwin.com",
      "betvictor.com",
      "coral.co.uk",
      "skybet.com",
      "betfred.com",
      "pinnacle.com",
      "1xbet.com",
      "22bet.com",
      "melbet.com",
      "parimatch.com",
      "betano.com",
      "sportingbet.com",
      "marathonbet.com",
      "bovada.lv",
      "betonline.ag",
      "mybookie.ag",
      "partypoker.com",
      "wsop.com",
      "leovegas.com",
      "casumo.com",
      "mrgreen.com",
      "betsson.com",
      "betsafe.com",
      "nordicbet.com",
      "dafabet.com",
      // Crypto casinos, prediction markets & skin gambling
      "stake.com",
      "stake.us",
      "roobet.com",
      "bc.game",
      "rollbit.com",
      "duelbits.com",
      "shuffle.com",
      "gamdom.com",
      "cloudbet.com",
      "bitcasino.io",
      "sportsbet.io",
      "polymarket.com",
      "kalshi.com",
      "csgoroll.com",
      "csgoempire.com",
    ],
    androidPackages: [
      "il.co.winner",
      "il.co.winner.app",
      "com.winner.app",
      "il.co.toto",
      "il.co.toto.winner",
      "com.bet365Wrapper.Bet365_Application",
      "com.bet365.sports",
      "com.bet365.games",
      "com.bet365.casino",
      "com.pyrsoftware.pokerstars.net",
      "com.pyrsoftware.pokerstars.com",
      "com.pyrsoftware.pokerstars.uk",
      "com.ggpoker.android",
      "com.nsus.ggpoker",
      "com.eight88.poker",
      "com.eight88.sport",
      "com.eight88.casino",
      "com.draftkings.sportsbook",
      "com.draftkings.dknativermg",
      "com.draftkings.casino",
      "com.fanduel.android.self",
      "com.fanduel.sportsbook",
      "com.fanduel.casino",
      "com.betmgm.sportsbook",
      "com.betmgm.casino",
      "com.williamhill.sports",
      "com.williamhill.vegas",
      "com.betway.sports",
      "com.betway.casino",
      "com.ladbrokes.sports",
      "com.paddypower.sports",
      "com.betfair.exchange",
      "com.betfair.sportsbook",
      "com.unibet.sports",
      "com.bwin.sports",
      "org.xbet.client1",
      "com.onexbet.client",
      "com.stake.app",
      "com.polymarket.app",
      "com.kalshi.mobile",
      "com.partypoker.android",
      "com.wsop.android",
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
    "vimeocdn.com",
    "dailymotion.com",
    "dmcdn.net",
    "rumble.com",
    "bitchute.com",
    "odysee.com",
    "v.redd.it",
    "video.twimg.com",
    "video.xx.fbcdn.net",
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
    ...SERVICES_BY_ID.gambling_betting.domains,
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
    // Stranger video-chat / cam platforms (major Israeli teen bypass vector)
    "ometv.chat",
    "ome.tv",
    "azarlive.com",
    "azar.live",
    "monkey.app",
    "monkey.cool",
    "chatroulette.com",
    "omegle.com",
    "omegleweb.com",
    "chathub.cam",
    "camsurf.com",
    "shagle.com",
    "flingster.com",
    "emeraldchat.com",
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
    // Google Translate web proxy & web archive / YouTube mirror bypasses
    "translate.goog",
    "web.archive.org",
    "archive.ph",
    "archive.is",
    "archive.today",
    "archive.md",
    "archive.li",
    "archive.vn",
    "yewtu.be",
    "invidious.io",
    "invidious.nerdvpn.de",
    "invidious.jing.rocks",
    "inv.nadeko.net",
    "piped.video",
    "pipedapi.kavin.rocks",
    "croxyproxy.com",
    "croxyproxy.rocks",
    "croxyproxy.net",
    "croxy.network",
    "croxy.org",
    "proxysite.com",
    "hide.me",
    "kproxy.com",
    "blockaway.net",
    "plainproxy.com",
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
    ...SERVICES_BY_ID.news_portals.domains,
    "tmz.com",
    "dailymail.co.uk",
    "thesun.co.uk",
    "nypost.com",
    "pagesix.com",
    "buzzfeed.com",
    "pplus.ynet.co.il",
    "tmi.maariv.co.il",
  ],
  ads_trackers: [
    // Google Sponsored, Shopping / PLA, AdSense, DoubleClick & AdMob
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "googletagservices.com",
    "adservice.google.com",
    "adservice.google.co.il",
    "ads.google.com",
    "adsense.google.com",
    "ads.youtube.com",
    "shopping.google.com",
    "shopping.google.co.il",
    "2mdn.net",
    "dartsearch.net",
    "googleadsserving.cn",
    "fundingchoicesmessages.google.com",
    "app-measurement.com",
    "admob.com",
    // Microsoft / Bing / Amazon / Yahoo Search Ads
    "bat.bing.com",
    "bat.bing.net",
    "ads.microsoft.com",
    "bingads.microsoft.com",
    "amazon-adsystem.com",
    "ads.yahoo.com",
    "adserver.yahoo.com",
    // Native Clickbait & Outstream Video Networks
    "taboola.com",
    "taboolasyndication.com",
    "tblcontent.com",
    "outbrain.com",
    "outbrainimg.com",
    "teads.tv",
    "mgid.com",
    "servenobid.com",
    "adskeeper.com",
    "revcontent.com",
    "primis.tech",
    "connatix.com",
    "sekindo.com",
    "artimedia.com",
    "artipbox.net",
    "browsi.com",
    "browsiprod.com",
    // Programmatic & Display Ad Networks
    "criteo.com",
    "criteo.net",
    "adnxs.com",
    "pubmatic.com",
    "rubiconproject.com",
    "openx.net",
    "casalemedia.com",
    "indexww.com",
    "smartadserver.com",
    "adsrvr.org",
    "bidswitch.net",
    "popads.net",
    "propellerads.com",
    "exoclick.com",
    "juicyads.com",
    "trafficjunky.com",
    // Mobile In-App Ad SDKs
    "applovin.com",
    "applvn.com",
    "ironsrc.com",
    "supersonicads.com",
    "unityads.unity3d.com",
    "vungle.com",
    "an.facebook.com",
    "pangle.io",
    "pangleglobal.com",
    // Israeli Portal Ad Servers (EasyListHebrew verified)
    "totalmedia2.ynet.co.il",
    "adserv.mako.co.il",
    "a.walla.co.il",
    "ads.one.co.il",
    "advsnx.net",
    "clickon.co.il",
    "wesell.co.il",
    "trustmedia.co.il",
  ],
  app_stores: [
    ...SERVICES_BY_ID.play_store.domains,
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

export interface GoogleTabGuardSpec {
  blockImages: boolean;
  blockVideos: boolean;
  blockNews: boolean;
  blockAiMode: boolean;
  blockShopping: boolean;
  blockAds: boolean;
}

/**
 * Android App Store & third-party APK store packages locked when `hideAppStore` is enabled (ADR-0027).
 * Single source of truth: the `play_store` catalog service.
 */
export const ANDROID_APP_STORE_PACKAGES: readonly string[] = [
  ...(SERVICES_BY_ID.play_store.androidPackages ?? []),
];

/**
 * Protection-level baseline categories (ADR-0023: ads_trackers is ON for every named level).
 * Shared by the DNS filter, the Android app guard, and the Dashboard service status pills
 * so all three surfaces always agree on what a level blocks.
 */
export function levelBaselineCategories(rawLevel?: string): CategoryId[] {
  const level = (rawLevel ?? "family").toLowerCase();
  if (level === "kosher") {
    return ["adult", "gambling", "social", "video", "dating", "bypass", "ads_trackers"];
  }
  if (level === "strict") {
    return ["adult", "gambling", "social", "video", "gaming", "dating", "bypass", "ads_trackers"];
  }
  if (level === "family") {
    return ["adult", "gambling", "dating", "bypass", "ads_trackers"];
  }
  if (level === "basic") {
    return ["adult", "ads_trackers"];
  }
  return [];
}

/** Categories whose apps are additionally locked at the Android app-launch level for a given level. */
function levelAppGuardCategories(level: string): ReadonlySet<CategoryId> {
  if (level === "kosher") return new Set<CategoryId>(["social", "video", "ai_chat", "news_gossip", "gambling"]);
  if (level === "strict") return new Set<CategoryId>(["social", "video", "ai_chat", "gambling"]);
  if (level === "family") return new Set<CategoryId>(["gambling"]);
  return new Set<CategoryId>();
}

/** Normalizes, validates and de-duplicates raw service ids (unknown ids are silently dropped). */
export function normalizeServiceIds(raw?: Iterable<string>): Set<ServiceId> {
  const result = new Set<ServiceId>();
  for (const value of raw ?? []) {
    if (typeof value !== "string") continue;
    const id = value.trim().toLowerCase();
    if (isValidServiceId(id)) result.add(id);
  }
  return result;
}

export interface AppGuardPolicyInput {
  level?: string;
  blockedServices?: Iterable<string>;
  /** Services the parent explicitly allowed — ALWAYS wins over level, category, and app-store lock. */
  allowedServices?: Iterable<string>;
  enabledCategories?: Iterable<string>;
  allowKosherTube?: boolean;
  hideAppStore?: boolean;
}

/**
 * Pure domain resolver: Android package names of every explicitly allowed service.
 * Sent to devices as `allowedAppPackages` so on-device offline defaults never re-block them.
 */
export function resolveAllowedAndroidPackages(policy: Pick<AppGuardPolicyInput, "allowedServices">): string[] {
  const packages = new Set<string>();
  for (const svcId of normalizeServiceIds(policy.allowedServices)) {
    for (const pkg of SERVICES_BY_ID[svcId].androidPackages ?? []) {
      packages.add(pkg);
    }
  }
  return Array.from(packages).sort();
}

/**
 * Pure domain resolver: derives the exact set of Android package names to block
 * at the OS / App-Launch level (Accessibility AppGuard + Device Owner) from policy.
 *
 * Golden Rule ("Explicit User Allow ALWAYS Wins"): packages of `allowedServices`
 * are removed from the result no matter which level, category, or lock added them.
 */
export function resolveBlockedAndroidPackages(policy: AppGuardPolicyInput): string[] {
  const packages = new Set<string>();
  const level = (policy.level ?? "family").toLowerCase();
  const enabledCats = new Set(Array.from(policy.enabledCategories ?? [], (c) => c.toLowerCase()));
  const blockedSvcs = normalizeServiceIds(policy.blockedServices);

  // Strict & Kosher automatically block social, video, and AI apps at the app level,
  // plus certificate-pinned Google App so searches run inside pre-render-filtered Chrome (ADR-0028).
  // Family, Strict & Kosher ALL lock gambling/betting apps at the app-launch level (Gamban parity).
  if (level === "kosher" || level === "strict") {
    packages.add("com.google.android.googlequicksearchbox");
  }
  const guardCats = levelAppGuardCategories(level);
  if (guardCats.size > 0) {
    for (const svc of SERVICES_CATALOG) {
      if (guardCats.has(svc.category)) {
        if (svc.id === "youtube" && policy.allowKosherTube) continue;
        for (const pkg of svc.androidPackages ?? []) {
          packages.add(pkg);
        }
      }
    }
  }

  // Category-level app blocking
  for (const svc of SERVICES_CATALOG) {
    if (enabledCats.has(svc.category)) {
      if (svc.id === "youtube" && policy.allowKosherTube) continue;
      for (const pkg of svc.androidPackages ?? []) {
        packages.add(pkg);
      }
    }
  }

  // Explicit per-service app blocking (including chrome_browser, youtube, news_portals, etc.)
  for (const svcId of blockedSvcs) {
    for (const pkg of SERVICES_BY_ID[svcId].androidPackages ?? []) {
      packages.add(pkg);
    }
  }

  // ADR-0027: Lock Google Play Store + OEM & third-party app stores when hideAppStore is enabled
  if (policy.hideAppStore) {
    for (const pkg of ANDROID_APP_STORE_PACKAGES) {
      packages.add(pkg);
    }
  }

  // Golden Rule: explicit parent allow ALWAYS wins
  for (const pkg of resolveAllowedAndroidPackages(policy)) {
    packages.delete(pkg);
  }

  return Array.from(packages);
}

export type ServiceStatusReason =
  | "allowed_override"
  | "explicit_block"
  | "level"
  | "category"
  | "app_store_lock"
  | "open";

export interface ServiceStatus {
  serviceId: ServiceId;
  /** Final effective verdict shown to the parent. */
  blocked: boolean;
  /** Would the protection level / categories / app-store lock block it without any manual choice? */
  blockedByBaseline: boolean;
  /** True when the parent manually allowed a service that the baseline would block. */
  overridesBaseline: boolean;
  reason: ServiceStatusReason;
}

/**
 * Pure, deterministic status of a single catalog service for the Dashboard.
 * Mirrors deriveEffectiveDnsFilter + resolveBlockedAndroidPackages precedence exactly:
 * allowedServices > blockedServices > level / category / app-store baseline.
 */
export function resolveServiceStatus(
  policy: AppGuardPolicyInput,
  serviceId: ServiceId
): ServiceStatus {
  const svc = SERVICES_BY_ID[serviceId];
  const level = (policy.level ?? "family").toLowerCase();
  const cats = new Set<string>(levelBaselineCategories(level));
  for (const c of policy.enabledCategories ?? []) cats.add(c.trim().toLowerCase());

  let baselineReason: ServiceStatusReason | null = null;
  if (
    // Kosher is allowlist-only (default-deny): every catalog service is closed unless allowed.
    level === "kosher" ||
    levelAppGuardCategories(level).has(svc.category) ||
    levelBaselineCategories(level).includes(svc.category)
  ) {
    baselineReason = "level";
  } else if (cats.has(svc.category)) {
    baselineReason = "category";
  } else if (svc.id === "play_store" && policy.hideAppStore) {
    baselineReason = "app_store_lock";
  }
  const blockedByBaseline = baselineReason !== null;

  const allowed = normalizeServiceIds(policy.allowedServices).has(serviceId);
  if (allowed) {
    return {
      serviceId,
      blocked: false,
      blockedByBaseline,
      overridesBaseline: blockedByBaseline,
      reason: "allowed_override",
    };
  }
  if (normalizeServiceIds(policy.blockedServices).has(serviceId)) {
    return { serviceId, blocked: true, blockedByBaseline, overridesBaseline: false, reason: "explicit_block" };
  }
  return {
    serviceId,
    blocked: blockedByBaseline,
    blockedByBaseline,
    overridesBaseline: false,
    reason: baselineReason ?? "open",
  };
}

export interface ServiceToggleResult {
  blockedServices: string[];
  allowedServices: string[];
}

/**
 * Pure state transition for a Dashboard service switch ("חסום" ⇄ "מותר").
 * - Allowing a baseline-blocked service records it in `allowedServices` (manual override wins).
 * - Blocking a baseline-open service records it in `blockedServices`.
 * The two lists are always kept mutually exclusive.
 */
export function toggleServiceAccess(
  policy: AppGuardPolicyInput,
  serviceId: ServiceId,
  nextBlocked: boolean
): ServiceToggleResult {
  const blocked = normalizeServiceIds(policy.blockedServices);
  const allowed = normalizeServiceIds(policy.allowedServices);
  const { blockedByBaseline } = resolveServiceStatus(
    { ...policy, blockedServices: [], allowedServices: [] },
    serviceId
  );
  blocked.delete(serviceId);
  allowed.delete(serviceId);
  if (nextBlocked && !blockedByBaseline) blocked.add(serviceId);
  if (!nextBlocked && blockedByBaseline) allowed.add(serviceId);
  return { blockedServices: Array.from(blocked), allowedServices: Array.from(allowed) };
}

/**
 * Pure domain resolver: determines which Google Search tabs (Images, Videos, News, AI Mode)
 * should be blocked on Android and in Slice 3 Deep Proxy.
 */
export function deriveGoogleTabGuard(policy: {
  level?: string;
  blockGoogleImages?: boolean;
  blockedServices?: Iterable<string>;
  allowedServices?: Iterable<string>;
  enabledCategories?: Iterable<string>;
}): GoogleTabGuardSpec {
  const level = (policy.level ?? "family").toLowerCase();
  const cats = new Set(Array.from(policy.enabledCategories ?? [], (c) => c.toLowerCase()));
  const svcs = normalizeServiceIds(policy.blockedServices);
  const allowedSvcs = normalizeServiceIds(policy.allowedServices);
  const isSvcBlocked = (id: ServiceId) => svcs.has(id) && !allowedSvcs.has(id);

  return {
    blockImages: Boolean(policy.blockGoogleImages) || level === "kosher" || level === "strict",
    blockVideos:
      level === "kosher" ||
      level === "strict" ||
      cats.has("video") ||
      isSvcBlocked("youtube"),
    blockNews:
      level === "kosher" ||
      cats.has("news_gossip") ||
      isSvcBlocked("news_portals"),
    blockAiMode:
      level === "kosher" ||
      level === "strict" ||
      cats.has("ai_chat") ||
      isSvcBlocked("chatgpt_ai"),
    blockShopping:
      level === "kosher" ||
      level === "strict" ||
      cats.has("ads_trackers"),
    blockAds: true,
  };
}
