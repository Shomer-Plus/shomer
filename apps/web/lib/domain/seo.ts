/**
 * Pure Bilingual (Hebrew & English) SEO & Structured Data Domain Module (ADR-0011).
 *
 * Strictly pure: zero Next.js, React, database, or server-runtime imports.
 */

export const DEFAULT_SITE_BASE_URL = "https://shomer-plus.onrender.com";

export const SITE_NAME = "Shomer+ — שומר+";

export const SITE_TITLE_DEFAULT =
  "שומר+ | Shomer+ — סינון אינטרנט חינם על המכשיר | Free Kosher Content Filter";

export const SITE_TITLE_TEMPLATE = "%s | שומר+ — Shomer+";

export const SITE_DESCRIPTION =
  "שומר+ (Shomer+) — סינון אינטרנט חינם, קוד פתוח ומקומי על המכשיר עבור Windows, Android, iPhone, macOS ו-Linux. אלטרנטיבה חינמית לאינטרנט רימון עם חסימת ערוצי וואטסאפ וטלפון עסקי כשר. Free open-source kosher content filter and parental control.";

export const SEO_KEYWORDS: readonly string[] = [
  "סינון אינטרנט חינם",
  "אלטרנטיבה לאינטרנט רימון",
  "חסימת ערוצי וואטסאפ",
  "טלפון עסקי כשר",
  "סינון תכנים למחשב",
  "סינון כשר לאנדרואיד",
  "סינון כשר לאייפון",
  "שומר פלוס",
  "Shomer+",
  "free kosher internet filter",
  "open source parental control",
  "Windows Android iPhone content filter",
  "on-device DNS content filter",
  "WhatsApp channel blocker",
] as const;

export type SitemapChangeFrequency =
  | "always"
  | "hourly"
  | "daily"
  | "weekly"
  | "monthly"
  | "yearly"
  | "never";

export interface PublicSitemapRoute {
  readonly path: string;
  readonly changeFrequency: SitemapChangeFrequency;
  readonly priority: number;
}

export const PUBLIC_SITEMAP_ROUTES: readonly PublicSitemapRoute[] = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },
  { path: "/guide", changeFrequency: "weekly", priority: 0.9 },
  { path: "/support", changeFrequency: "monthly", priority: 0.7 },
  { path: "/reseller", changeFrequency: "weekly", priority: 0.8 },
  { path: "/dashboard", changeFrequency: "weekly", priority: 0.6 },
] as const;

export interface SeoAlternates {
  canonical: string;
  languages: {
    "he-IL": string;
    "en-US": string;
    "x-default": string;
  };
}

export interface SoftwareApplicationJsonLd {
  "@context": "https://schema.org";
  "@type": "SoftwareApplication";
  name: string;
  alternateName: string[];
  url: string;
  applicationCategory: string;
  operatingSystem: string;
  inLanguage: string[];
  isAccessibleForFree: boolean;
  license: string;
  description: string;
  offers: {
    "@type": "Offer";
    price: string;
    priceCurrency: string;
  };
  featureList: string[];
}

export interface OrganizationJsonLd {
  "@context": "https://schema.org";
  "@type": "Organization";
  name: string;
  alternateName: string;
  url: string;
  logo: string;
  description: string;
  knowsLanguage: string[];
}

export interface FaqEntry {
  question: string;
  answer: string;
}

export interface FaqPageJsonLd {
  "@context": "https://schema.org";
  "@type": "FAQPage";
  mainEntity: Array<{
    "@type": "Question";
    name: string;
    acceptedAnswer: {
      "@type": "Answer";
      text: string;
    };
  }>;
}

/**
 * Resolves the canonical production base URL without trailing slashes.
 * Falls back to `https://shomer-plus.onrender.com` when unset or invalid.
 */
export function getSiteBaseUrl(rawUrl?: string): string {
  const candidate = (rawUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? "").trim();
  if (!candidate) {
    return DEFAULT_SITE_BASE_URL;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return DEFAULT_SITE_BASE_URL;
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return DEFAULT_SITE_BASE_URL;
  }
}

/**
 * Returns a `URL` instance suitable for Next.js `metadataBase`.
 */
export function getMetadataBaseUrl(rawUrl?: string): URL {
  return new URL(getSiteBaseUrl(rawUrl));
}

function normalizePathname(pathname: string): string {
  const trimmed = pathname.trim();
  if (!trimmed || trimmed === "/") {
    return "/";
  }
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const normalized = withLeadingSlash.replace(/\/+$/, "");
  return normalized || "/";
}

/**
 * Builds canonical and bilingual hreflang alternates (`he-IL`, `en-US`, `x-default`).
 */
export function buildAlternates(
  pathname = "/",
  baseUrl?: string
): SeoAlternates {
  const base = getSiteBaseUrl(baseUrl);
  const path = normalizePathname(pathname);
  const canonical = path === "/" ? `${base}/` : `${base}${path}`;

  return {
    canonical,
    languages: {
      "he-IL": `${canonical}?lang=he`,
      "en-US": `${canonical}?lang=en`,
      "x-default": canonical,
    },
  };
}

/**
 * Builds Schema.org `SoftwareApplication` JSON-LD for Shomer+.
 */
export function buildSoftwareApplicationJsonLd(
  baseUrl?: string
): SoftwareApplicationJsonLd {
  const url = getSiteBaseUrl(baseUrl);

  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Shomer+ (שומר+)",
    alternateName: ["Shomer+", "Shomer", "שומר+", "שומר", "שומר פלוס"],
    url,
    applicationCategory: "SecurityApplication",
    operatingSystem: "Windows, Android, iOS, macOS, Linux",
    inLanguage: ["he", "en"],
    isAccessibleForFree: true,
    license: "https://opensource.org/licenses/MIT",
    description: SITE_DESCRIPTION,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: [
      "100% on-device DNS content filtering with zero browsing telemetry",
      "WhatsApp Channel Guard for Android Device Owner business phones",
      "Supervised iOS MDM protection profiles",
      "Quiet Hours & Shabbat automatic schedules",
      "Israeli banking, health, and government essentials allowlist",
    ],
  };
}

/**
 * Builds Schema.org `Organization` JSON-LD for Shomer+.
 */
export function buildOrganizationJsonLd(baseUrl?: string): OrganizationJsonLd {
  const url = getSiteBaseUrl(baseUrl);

  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Shomer+",
    alternateName: "שומר+",
    url,
    logo: `${url}/opengraph-image`,
    description: SITE_DESCRIPTION,
    knowsLanguage: ["he", "en"],
  };
}

/**
 * Builds Schema.org `FAQPage` JSON-LD from a list of question/answer entries.
 */
export function buildFaqPageJsonLd(
  entries: readonly FaqEntry[]
): FaqPageJsonLd {
  const mainEntity = entries
    .map((entry) => ({
      question: entry.question.trim(),
      answer: entry.answer.trim(),
    }))
    .filter((entry) => entry.question.length > 0 && entry.answer.length > 0)
    .map((entry) => ({
      "@type": "Question" as const,
      name: entry.question,
      acceptedAnswer: {
        "@type": "Answer" as const,
        text: entry.answer,
      },
    }));

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity,
  };
}

/**
 * Safely serializes JSON-LD for embedding inside a `<script type="application/ld+json">` tag.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}
