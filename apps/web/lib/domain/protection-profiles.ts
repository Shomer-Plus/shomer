/**
 * Pure Domain Module: Canonical Protection Profiles (Slice 1 / Issue #2).
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export type ProtectionProfileId = "kosher_business" | "family_safe" | "strict_kids" | "custom";

export type DomainPolicyLevel = "basic" | "family" | "strict" | "kosher" | "custom";

export const VALID_PROTECTION_PROFILE_IDS: readonly ProtectionProfileId[] = [
  "kosher_business",
  "family_safe",
  "strict_kids",
  "custom",
] as const;

export const GOOGLE_NO_IMAGES_DOMAINS: readonly string[] = [
  // Google Images & Search thumbnail CDNs
  "images.google.com",
  "images.google.co.il",
  "encrypted-tbn0.gstatic.com",
  "encrypted-tbn1.gstatic.com",
  "encrypted-tbn2.gstatic.com",
  "encrypted-tbn3.gstatic.com",
  "encrypted-tbn4.gstatic.com",
  "encrypted-tbn5.gstatic.com",
  "t0.gstatic.com",
  "t1.gstatic.com",
  "t2.gstatic.com",
  "t3.gstatic.com",
  // Google Knowledge Panel / user-content / avatar image proxies
  "googleusercontent.com",
  "lh1.googleusercontent.com",
  "lh2.googleusercontent.com",
  "lh3.googleusercontent.com",
  "lh4.googleusercontent.com",
  "lh5.googleusercontent.com",
  "lh6.googleusercontent.com",
  "lh7.googleusercontent.com",
  "lh8.googleusercontent.com",
  // YouTube & Google video thumbnail CDNs
  "i.ytimg.com",
  "i1.ytimg.com",
  "i2.ytimg.com",
  "i3.ytimg.com",
  "i4.ytimg.com",
  "i9.ytimg.com",
  "s.ytimg.com",
  "yt3.ggpht.com",
  "yt4.ggpht.com",
  "ggpht.com",
  "img.youtube.com",
  // Singer / celebrity / Knowledge Panel photo & album-art CDNs
  "upload.wikimedia.org",
  "i.scdn.co",
  "mosaic.scdn.co",
  "is1-ssl.mzstatic.com",
  "is2-ssl.mzstatic.com",
  "is3-ssl.mzstatic.com",
  "is4-ssl.mzstatic.com",
  "is5-ssl.mzstatic.com",
  // Bing, DuckDuckGo, Brave & Yahoo thumbnail proxies
  "th.bing.com",
  "tse1.mm.bing.net",
  "tse2.mm.bing.net",
  "tse3.mm.bing.net",
  "tse4.mm.bing.net",
  "external-content.duckduckgo.com",
  "imgs.search.brave.com",
  "s.yimg.com",
  "sp.yimg.com",
  // Visual search & unfiltered GIF platforms
  "lens.google.com",
  "giphy.com",
  "gph.is",
  "tenor.com",
  "yandex.net",
  "yastatic.net",
  "avatars.mds.yandex.net",
] as const;

export const UNFILTERED_SEARCH_ENGINE_DOMAINS: readonly string[] = [
  "yandex.com",
  "yandex.ru",
  "ya.ru",
  "search.brave.com",
  "startpage.com",
  "qwant.com",
  "search.yahoo.com",
  "ecosia.org",
  "swisscows.com",
] as const;

export const STANDARD_YOUTUBE_DOMAINS: readonly string[] = [
  "youtube.com",
  "youtu.be",
  "m.youtube.com",
  "youtube-nocookie.com",
] as const;

export const KOSHERTUBE_DOMAINS: readonly string[] = [
  "koshertube.com",
  "www.koshertube.com",
] as const;

export const KOSHER_BUSINESS_APP_IDS: readonly string[] = [
  "whatsapp",
  "waze",
  "bit",
  "paybox",
  "bank-leumi",
  "bank-hapoalim",
  "bank-discount",
  "bank-mizrahi",
  "gmail",
  "google-maps",
  "calendar",
] as const;

export const STRICT_KIDS_APP_IDS: readonly string[] = [
  "whatsapp",
  "waze",
  "calendar",
] as const;

export const FAMILY_SAFE_APP_IDS: readonly string[] = [
  ...KOSHER_BUSINESS_APP_IDS,
  "spotify",
  "zoom",
] as const;

export interface ProtectionProfileCatalogEntry {
  id: ProtectionProfileId;
  labelHe: string;
  labelEn: string;
  descriptionHe: string;
  descriptionEn: string;
  defaultLevel: DomainPolicyLevel;
}

export const PROTECTION_PROFILES: readonly ProtectionProfileCatalogEntry[] = [
  {
    id: "kosher_business",
    labelHe: "עסקי כשר",
    labelEn: "Kosher Business",
    descriptionHe: "וואטסאפ ללא ערוצים, ווייז, בנקים, ביט וגוגל ללא תמונות — ללא רשתות חברתיות או יוטיוב.",
    descriptionEn: "WhatsApp without Channels, Waze, Banks, Bit, and Google No-Images — zero social media or YouTube.",
    defaultLevel: "kosher",
  },
  {
    id: "family_safe",
    labelHe: "משפחה מוגנת",
    labelEn: "Family Safe",
    descriptionHe: "חסימת אתרים פוגעניים, הימורים ונוזקות עם SafeSearch מופעל לכל הבית.",
    descriptionEn: "Blocks adult, gambling, malware, and phishing domains with SafeSearch enforced.",
    defaultLevel: "family",
  },
  {
    id: "strict_kids",
    labelHe: "ילדים מחמיר",
    labelEn: "Strict Kids",
    descriptionHe: "נעילת חנות האפליקציות, חסימת רשתות חברתיות, תמונות גוגל וערוצי וואטסאפ.",
    descriptionEn: "Hides App Store, blocks social networks, Google Images, and WhatsApp Channels.",
    defaultLevel: "strict",
  },
  {
    id: "custom",
    labelHe: "מותאם אישית",
    labelEn: "Custom",
    descriptionHe: "שליטה ידנית מלאה בקטגוריות, דומיינים ואפליקציות מאושרות.",
    descriptionEn: "Full manual control over categories, domains, and approved apps.",
    defaultLevel: "custom",
  },
] as const;

export interface ResolvedProtectionProfile {
  id: ProtectionProfileId;
  level: DomainPolicyLevel;
  allowedAppIds: string[];
  hideAppStore: boolean;
  blockGoogleImages: boolean;
  blockWhatsAppChannels: boolean;
  enforceSafeSearch: boolean;
  allowKosherTube: boolean;
  enabledCategories: string[];
  blockedImageDomains: string[];
  customBlocklist: string[];
  customAllowlist: string[];
}

export interface ResolveProfileOptions {
  allowKosherTube?: boolean;
}

export function isValidProtectionProfileId(value: unknown): value is ProtectionProfileId {
  return (
    typeof value === "string" &&
    (VALID_PROTECTION_PROFILE_IDS as readonly string[]).includes(value)
  );
}

export function resolveProtectionProfile(
  preset: ProtectionProfileId,
  options: ResolveProfileOptions = {}
): ResolvedProtectionProfile {
  const allowKosherTube = Boolean(options.allowKosherTube);

  if (preset === "kosher_business") {
    const allowedAppIds = allowKosherTube
      ? [...KOSHER_BUSINESS_APP_IDS, "koshertube"]
      : [...KOSHER_BUSINESS_APP_IDS];
    return {
      id: "kosher_business",
      level: "kosher",
      allowedAppIds,
      hideAppStore: true,
      blockGoogleImages: true,
      blockWhatsAppChannels: true,
      enforceSafeSearch: true,
      allowKosherTube,
      enabledCategories: ["adult", "gambling", "social", "video", "ads_trackers", "malware", "phishing"],
      blockedImageDomains: [...GOOGLE_NO_IMAGES_DOMAINS],
      customBlocklist: [...STANDARD_YOUTUBE_DOMAINS, ...GOOGLE_NO_IMAGES_DOMAINS],
      customAllowlist: allowKosherTube ? [...KOSHERTUBE_DOMAINS] : [],
    };
  }

  if (preset === "strict_kids") {
    const allowedAppIds = allowKosherTube
      ? [...STRICT_KIDS_APP_IDS, "koshertube"]
      : [...STRICT_KIDS_APP_IDS];
    return {
      id: "strict_kids",
      level: "strict",
      allowedAppIds,
      hideAppStore: true,
      blockGoogleImages: true,
      blockWhatsAppChannels: true,
      enforceSafeSearch: true,
      allowKosherTube,
      enabledCategories: ["adult", "gambling", "social", "gaming", "video", "ads_trackers", "malware", "phishing"],
      blockedImageDomains: [...GOOGLE_NO_IMAGES_DOMAINS],
      customBlocklist: [...STANDARD_YOUTUBE_DOMAINS, ...GOOGLE_NO_IMAGES_DOMAINS],
      customAllowlist: allowKosherTube ? [...KOSHERTUBE_DOMAINS] : [],
    };
  }

  if (preset === "family_safe") {
    const allowedAppIds = allowKosherTube
      ? [...FAMILY_SAFE_APP_IDS, "koshertube"]
      : [...FAMILY_SAFE_APP_IDS];
    return {
      id: "family_safe",
      level: "family",
      allowedAppIds,
      hideAppStore: false,
      blockGoogleImages: false,
      blockWhatsAppChannels: false,
      enforceSafeSearch: true,
      allowKosherTube,
      enabledCategories: ["adult", "gambling", "ads_trackers", "malware", "phishing"],
      blockedImageDomains: [],
      customBlocklist: [],
      customAllowlist: allowKosherTube ? [...KOSHERTUBE_DOMAINS] : [],
    };
  }

  // custom
  return {
    id: "custom",
    level: "custom",
    allowedAppIds: allowKosherTube ? [...KOSHER_BUSINESS_APP_IDS, "koshertube"] : [...KOSHER_BUSINESS_APP_IDS],
    hideAppStore: false,
    blockGoogleImages: false,
    blockWhatsAppChannels: false,
    enforceSafeSearch: true,
    allowKosherTube,
    enabledCategories: ["adult", "gambling", "malware", "phishing"],
    blockedImageDomains: [],
    customBlocklist: [],
    customAllowlist: allowKosherTube ? [...KOSHERTUBE_DOMAINS] : [],
  };
}

export interface ProtectionProfilePatch {
  profilePreset: ProtectionProfileId;
  allowKosherTube: boolean;
  level: DomainPolicyLevel;
  allowedAppIds: string[];
  hideAppStore: boolean;
  blockGoogleImages: boolean;
  blockWhatsAppChannels: boolean;
  enforceSafeSearch: boolean;
  enabledCategories: string[];
  customBlocklist: string[];
  customAllowlist: string[];
}

export function applyProtectionProfileToPatch(
  preset: ProtectionProfileId,
  options: ResolveProfileOptions = {}
): ProtectionProfilePatch {
  const resolved = resolveProtectionProfile(preset, options);
  return {
    profilePreset: resolved.id,
    allowKosherTube: resolved.allowKosherTube,
    level: resolved.level,
    allowedAppIds: resolved.allowedAppIds,
    hideAppStore: resolved.hideAppStore,
    blockGoogleImages: resolved.blockGoogleImages,
    blockWhatsAppChannels: resolved.blockWhatsAppChannels,
    enforceSafeSearch: resolved.enforceSafeSearch,
    enabledCategories: resolved.enabledCategories,
    customBlocklist: resolved.customBlocklist,
    customAllowlist: resolved.customAllowlist,
  };
}
