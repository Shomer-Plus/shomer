import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deriveEffectiveDnsFilter,
  evaluateDomainAgainstFilter,
} from "@/lib/domain/effective-blocklist";
import { deriveGoogleTabGuard } from "@/lib/domain/services-catalog";
import {
  _resetCommunityFeedForTest,
  _setCommunityFeedForTest,
  isBlockedByCommunityFeed,
} from "@/lib/server/community-doh-cache";

describe("ADR-0023 Zero-Sponsored Results, Google Shopping & Ad-Network Shield", () => {
  afterEach(() => {
    _resetCommunityFeedForTest();
    vi.restoreAllMocks();
  });

  it("blocks sponsored ads, Google Shopping, Taboola/Outbrain, mobile ad SDKs & Israeli ad servers by default on ALL levels", () => {
    for (const level of ["basic", "family", "strict", "kosher"] as const) {
      const filter = deriveEffectiveDnsFilter({ level, enforceSafeSearch: true });
      for (const adDomain of [
        "www.googleadservices.com",
        "pagead2.googlesyndication.com",
        "adclick.g.doubleclick.net",
        "adservice.google.co.il",
        "shopping.google.co.il",
        "cdn.taboola.com",
        "widgets.outbrain.com",
        "totalmedia2.ynet.co.il",
        "adserv.mako.co.il",
        "d.applovin.com",
      ]) {
        const decision = evaluateDomainAgainstFilter(adDomain, filter);
        expect(decision.blocked, `Expected ${adDomain} blocked on ${level}`).toBe(true);
      }
      // Organic Google Search remains 100% functional
      expect(evaluateDomainAgainstFilter("www.google.co.il", filter).blocked).toBe(false);
    }
  });

  it("excludes broad KOSHER_ESSENTIAL_ALLOWLIST parents (google.com) from explicitAllowedDomains", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "kosher",
      customAllowlist: ["my-safe-work.example"],
    });
    expect(filter.allowedDomains).toContain("google.com");
    expect(filter.explicitAllowedDomains).not.toContain("google.com");
    expect(filter.explicitAllowedDomains).toContain("my-safe-work.example");
  });

  it("derives blockShopping and blockAds in GoogleTabGuard", () => {
    expect(deriveGoogleTabGuard({ level: "kosher" })).toMatchObject({
      blockShopping: true,
      blockAds: true,
    });
    expect(deriveGoogleTabGuard({ level: "family", enabledCategories: ["ads_trackers"] })).toMatchObject({
      blockShopping: true,
      blockAds: true,
    });
  });

  it("matches RAM-only HaGeZi ads_trackers community feed with strict Zero-Log guarantee", () => {
    _setCommunityFeedForTest("ads_trackers", ["sponsored-tracker.example"]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    expect(
      isBlockedByCommunityFeed("pixel.sponsored-tracker.example", {
        adult: true,
        gambling: true,
        ads_trackers: true,
      })
    ).toBe(true);
    expect(
      isBlockedByCommunityFeed("pixel.sponsored-tracker.example", {
        adult: true,
        gambling: true,
        ads_trackers: false,
      })
    ).toBe(false);
    expect(logSpy).not.toHaveBeenCalled();
  });
});
