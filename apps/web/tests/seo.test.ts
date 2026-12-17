import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_SITE_BASE_URL,
  PUBLIC_SITEMAP_ROUTES,
  SEO_KEYWORDS,
  buildAlternates,
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  buildWebSiteJsonLd,
  getMetadataBaseUrl,
  getSiteBaseUrl,
  serializeJsonLd,
} from "../lib/domain/seo";

const ORIGINAL_APP_URL = process.env.NEXT_PUBLIC_APP_URL;

afterEach(() => {
  if (ORIGINAL_APP_URL === undefined) {
    delete process.env.NEXT_PUBLIC_APP_URL;
  } else {
    process.env.NEXT_PUBLIC_APP_URL = ORIGINAL_APP_URL;
  }
});

describe("Bilingual SEO & Structured Data Domain (ADR-0011)", () => {
  describe("base URL resolution", () => {
    it("defaults to https://shomer-plus.onrender.com when NEXT_PUBLIC_APP_URL is unset or blank", () => {
      delete process.env.NEXT_PUBLIC_APP_URL;
      expect(getSiteBaseUrl()).toBe("https://shomer-plus.onrender.com");
      expect(DEFAULT_SITE_BASE_URL).toBe("https://shomer-plus.onrender.com");

      process.env.NEXT_PUBLIC_APP_URL = "   ";
      expect(getSiteBaseUrl()).toBe("https://shomer-plus.onrender.com");
    });

    it("trims whitespace and strips trailing slashes from custom URLs", () => {
      process.env.NEXT_PUBLIC_APP_URL = "  https://custom.shomer.org///  ";
      expect(getSiteBaseUrl()).toBe("https://custom.shomer.org");
      expect(getSiteBaseUrl("https://override.example.com/")).toBe(
        "https://override.example.com"
      );
    });

    it("falls back to default URL on malformed or non-HTTP(S) URLs", () => {
      expect(getSiteBaseUrl("not-a-valid-url")).toBe(DEFAULT_SITE_BASE_URL);
      expect(getSiteBaseUrl("javascript:alert(1)")).toBe(DEFAULT_SITE_BASE_URL);
      expect(getSiteBaseUrl("ftp://files.example.com")).toBe(DEFAULT_SITE_BASE_URL);
    });

    it("returns a valid URL instance from getMetadataBaseUrl", () => {
      const url = getMetadataBaseUrl("https://shomer-plus.onrender.com/");
      expect(url).toBeInstanceOf(URL);
      expect(url.origin).toBe("https://shomer-plus.onrender.com");
    });
  });

  describe("bilingual keywords and canonical/hreflang alternates", () => {
    it("includes required Hebrew and English high-intent SEO keywords", () => {
      expect(SEO_KEYWORDS).toContain("סינון אינטרנט חינם");
      expect(SEO_KEYWORDS).toContain("אלטרנטיבה לאינטרנט רימון");
      expect(SEO_KEYWORDS).toContain("חסימת ערוצי וואטסאפ");
      expect(SEO_KEYWORDS).toContain("טלפון עסקי כשר");
      expect(SEO_KEYWORDS).toContain("free kosher internet filter");
      expect(SEO_KEYWORDS).toContain("open source parental control");
      expect(SEO_KEYWORDS).toContain("Windows Android iPhone content filter");
    });

    it("builds canonical and hreflang alternates for root path", () => {
      const alternates = buildAlternates("/", "https://shomer-plus.onrender.com");
      expect(alternates).toEqual({
        canonical: "https://shomer-plus.onrender.com/",
        languages: {
          "he-IL": "https://shomer-plus.onrender.com/?lang=he",
          "en-US": "https://shomer-plus.onrender.com/?lang=en",
          "x-default": "https://shomer-plus.onrender.com/",
        },
      });
    });

    it("normalizes nested pathnames for canonical and hreflang alternates", () => {
      const alternates = buildAlternates("guide/", "https://shomer-plus.onrender.com/");
      expect(alternates).toEqual({
        canonical: "https://shomer-plus.onrender.com/guide",
        languages: {
          "he-IL": "https://shomer-plus.onrender.com/guide?lang=he",
          "en-US": "https://shomer-plus.onrender.com/guide?lang=en",
          "x-default": "https://shomer-plus.onrender.com/guide",
        },
      });
    });

    it("exposes all expected public sitemap routes", () => {
      const paths = PUBLIC_SITEMAP_ROUTES.map((route) => route.path);
      expect(paths).toEqual(["/", "/compare", "/guide", "/reseller", "/support", "/dashboard"]);
    });
  });

  describe("JSON-LD structured data builders", () => {
    it("builds valid SoftwareApplication JSON-LD with free price '0'", () => {
      const app = buildSoftwareApplicationJsonLd("https://shomer-plus.onrender.com");
      expect(app["@context"]).toBe("https://schema.org");
      expect(app["@type"]).toBe("SoftwareApplication");
      expect(app.url).toBe("https://shomer-plus.onrender.com");
      expect(app.isAccessibleForFree).toBe(true);
      expect(app.offers["@type"]).toBe("Offer");
      expect(app.offers.price).toBe("0");
      expect(app.inLanguage).toEqual(["he", "en"]);
      expect(app.operatingSystem).toContain("Windows");
      expect(app.operatingSystem).toContain("Android");
      expect(app.operatingSystem).toContain("iOS");
    });

    it("builds valid Organization JSON-LD with GitHub sameAs", () => {
      const org = buildOrganizationJsonLd("https://shomer-plus.onrender.com");
      expect(org["@context"]).toBe("https://schema.org");
      expect(org["@type"]).toBe("Organization");
      expect(org.name).toBe("Shomer+");
      expect(org.url).toBe("https://shomer-plus.onrender.com");
      expect(org.logo).toBe("https://shomer-plus.onrender.com/opengraph-image");
      expect(org.sameAs).toContain("https://github.com/Shomer-Plus/shomer");
      expect(org.knowsLanguage).toEqual(["he", "en"]);
    });

    it("builds valid WebSite and BreadcrumbList JSON-LD", () => {
      const site = buildWebSiteJsonLd("https://shomer-plus.onrender.com");
      expect(site["@type"]).toBe("WebSite");
      expect(site.name).toBe("שומר+");
      expect(site.inLanguage).toEqual(["he-IL", "en-US"]);

      const crumbs = buildBreadcrumbJsonLd(
        [
          { name: "דף הבית", path: "/" },
          { name: "השוואה", path: "/compare" },
        ],
        "https://shomer-plus.onrender.com"
      );
      expect(crumbs["@type"]).toBe("BreadcrumbList");
      expect(crumbs.itemListElement).toHaveLength(2);
      expect(crumbs.itemListElement[1].item).toBe("https://shomer-plus.onrender.com/compare");
    });

    it("builds valid FAQPage JSON-LD and drops blank entries", () => {
      const faq = buildFaqPageJsonLd([
        {
          question: "  האם שומר+ באמת חינם?  ",
          answer: "  כן, קוד פתוח וחינם לחלוטין לשימוש אישי ומשפחתי.  ",
        },
        {
          question: "   ",
          answer: "Should be skipped",
        },
        {
          question: "Does Shomer+ work on Windows, Android, and iPhone?",
          answer: "Yes, with on-device DNS, Android Device Owner, and Supervised iOS MDM.",
        },
      ]);

      expect(faq["@context"]).toBe("https://schema.org");
      expect(faq["@type"]).toBe("FAQPage");
      expect(faq.mainEntity).toHaveLength(2);
      expect(faq.mainEntity[0]).toEqual({
        "@type": "Question",
        name: "האם שומר+ באמת חינם?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "כן, קוד פתוח וחינם לחלוטין לשימוש אישי ומשפחתי.",
        },
      });
      expect(faq.mainEntity[1]["@type"]).toBe("Question");
    });

    it("escapes HTML-unsafe characters in serializeJsonLd while preserving valid JSON", () => {
      const payload = {
        name: "Shomer+ </script><script>alert(1)</script> & Friends",
      };
      const serialized = serializeJsonLd(payload);
      expect(serialized).not.toContain("</script>");
      expect(serialized).not.toContain("<");
      expect(serialized).not.toContain(">");
      expect(serialized).not.toContain("&");
      expect(JSON.parse(serialized)).toEqual(payload);
    });
  });
});
