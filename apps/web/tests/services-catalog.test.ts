import { describe, expect, it } from "vitest";
import { parseDnsQueryWire } from "../lib/domain/doh-wire";
import { deriveEffectiveDnsFilter } from "../lib/domain/effective-blocklist";
import {
  CATALOG_CATEGORY_DOMAINS,
  isValidServiceId,
  resolveCatalogDomains,
  SERVICES_CATALOG,
  UPSTREAM_DNS_PROFILES,
} from "../lib/domain/services-catalog";

describe("Granular 16-Service & 10-Category Catalog (ADR-0016)", () => {
  it("exposes all 20 individually toggleable services with bilingual names and domains", () => {
    expect(SERVICES_CATALOG).toHaveLength(20);
    const ids = new Set(SERVICES_CATALOG.map((s) => s.id));
    expect(ids.size).toBe(20);
    for (const svc of SERVICES_CATALOG) {
      expect(svc.nameHe.length).toBeGreaterThan(1);
      expect(svc.nameEn.length).toBeGreaterThan(1);
      expect(svc.domains.length).toBeGreaterThan(0);
      expect(isValidServiceId(svc.id)).toBe(true);
    }
    expect(isValidServiceId("nonexistent_service")).toBe(false);
  });

  it("exposes all 11 protection categories including ai_chat, news_gossip, ads_trackers, and app_stores", () => {
    const categories = Object.keys(CATALOG_CATEGORY_DOMAINS);
    expect(categories).toEqual(
      expect.arrayContaining([
        "adult",
        "gambling",
        "social",
        "video",
        "gaming",
        "dating",
        "bypass",
        "ai_chat",
        "news_gossip",
        "ads_trackers",
        "app_stores",
      ])
    );
    expect(categories).toHaveLength(11);
  });

  it("expands individual blockedServices into complete multi-CDN and mobile API domains", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "basic",
      enabledCategories: ["adult"],
      blockedServices: ["tiktok", "chatgpt_ai"],
    });
    expect(filter.blockedDomains).toEqual(
      expect.arrayContaining([
        "tiktok.com",
        "tiktokv.com",
        "tiktokcdn.com",
        "byteoversea.com",
        "character.ai",
        "chatgpt.com",
      ])
    );
    // Instagram was NOT blocked on basic level
    expect(filter.blockedDomains).not.toContain("instagram.com");
  });

  it("supports ai_chat, news_gossip, and ads_trackers categories independently", () => {
    const domains = resolveCatalogDomains({
      enabledCategories: ["ai_chat", "news_gossip", "ads_trackers"],
    });
    expect(domains).toContain("character.ai");
    expect(domains).toContain("tmz.com");
    expect(domains).toContain("doubleclick.net");
  });

  it("never exposes unfiltered DNS resolvers (9.9.9.9 / 8.8.8.8) in any upstream profile", () => {
    const allIpv4 = [...UPSTREAM_DNS_PROFILES.family.ipv4, ...UPSTREAM_DNS_PROFILES.security.ipv4];
    expect(allIpv4).not.toContain("9.9.9.9");
    expect(allIpv4).not.toContain("8.8.8.8");
    expect(allIpv4).not.toContain("1.1.1.1");

    const familyFilter = deriveEffectiveDnsFilter({ level: "family" });
    expect(familyFilter.upstreamDns[0]).toBe("1.1.1.3");
    expect(familyFilter.upstreamDohUrls).toEqual([
      "https://family.cloudflare-dns.com/dns-query",
      "https://family.adguard-dns.com/dns-query",
      "https://doh.cleanbrowsing.org/doh/family-filter/",
    ]);
  });

  it("always preserves Shomer+ critical recovery domains even when customBlocklist tries to block them", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "strict",
      blockedServices: ["tiktok", "instagram", "youtube"],
      customBlocklist: ["shomer-plus.onrender.com", "github.com"],
    });
    expect(filter.blockedDomains).not.toContain("shomer-plus.onrender.com");
    expect(filter.allowedDomains).toContain("shomer-plus.onrender.com");
  });

  it("rejects truncated DNS wire queries missing the 4-byte QTYPE+QCLASS suffix", () => {
    // 12-byte header (QDCOUNT=1) + QNAME "a.b" (1,'a',1,'b',0) + only 2 trailing bytes (missing QCLASS)
    const truncated = new Uint8Array([
      0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      1, 0x61, 1, 0x62, 0x00,
      0x00, 0x01, // QTYPE present, QCLASS missing!
    ]);
    expect(parseDnsQueryWire(truncated)).toBeNull();

    // Valid 4-byte QTYPE + QCLASS succeeds
    const valid = new Uint8Array([...truncated, 0x00, 0x01]);
    const parsed = parseDnsQueryWire(valid);
    expect(parsed).not.toBeNull();
    expect(parsed?.qname).toBe("a.b");
    expect(parsed?.qtype).toBe(1);
    expect(parsed?.questionEndOffset).toBe(valid.length);
  });
});
