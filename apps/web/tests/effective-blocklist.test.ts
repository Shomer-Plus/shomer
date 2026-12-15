import { describe, expect, it } from "vitest";
import { deriveEffectiveDnsFilter } from "@/lib/domain/effective-blocklist";

describe("deriveEffectiveDnsFilter", () => {
  it("blocks TikTok, Instagram, and YouTube for kosher level", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "kosher",
      blockGoogleImages: true,
    });

    expect(filter.blockedDomains).toContain("tiktok.com");
    expect(filter.blockedDomains).toContain("tiktokv.com");
    expect(filter.blockedDomains).toContain("instagram.com");
    expect(filter.blockedDomains).toContain("youtube.com");
    expect(filter.blockedDomains).toContain("images.google.com");
    expect(filter.upstreamDns).toEqual(["1.1.1.3", "1.0.0.3", "9.9.9.9"]);
  });

  it("respects customBlocklist and customAllowlist overrides", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "family",
      enabledCategories: ["social"],
      customBlocklist: ["https://www.example-blocked.com/path"],
      customAllowlist: ["tiktok.com"],
    });

    expect(filter.blockedDomains).toContain("example-blocked.com");
    expect(filter.blockedDomains).not.toContain("tiktok.com");
    expect(filter.allowedDomains).toContain("tiktok.com");
  });

  it("never blocks Shomer+ emergency recovery domains even if placed in customBlocklist", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "strict",
      customBlocklist: ["shomer-plus.onrender.com", "sub.shomer-plus.onrender.com", "tiktok.com"],
    });

    expect(filter.blockedDomains).not.toContain("shomer-plus.onrender.com");
    expect(filter.blockedDomains).not.toContain("sub.shomer-plus.onrender.com");
    expect(filter.blockedDomains).toContain("tiktok.com");
    expect(filter.allowedDomains).toContain("shomer-plus.onrender.com");
  });

  it("unblocks TikTok and YouTube when switching down to basic or family level", () => {
    const basic = deriveEffectiveDnsFilter({
      level: "basic",
      enabledCategories: ["adult", "malware", "phishing"],
      blockGoogleImages: false,
      customBlocklist: [],
    });
    expect(basic.blockedDomains).not.toContain("tiktok.com");
    expect(basic.blockedDomains).not.toContain("youtube.com");
    expect(basic.upstreamDns).toEqual(["1.1.1.2", "1.0.0.2", "9.9.9.9"]);

    const family = deriveEffectiveDnsFilter({
      level: "family",
      enabledCategories: ["adult", "gambling", "malware", "phishing"],
      blockGoogleImages: false,
      customBlocklist: [],
    });
    expect(family.blockedDomains).not.toContain("tiktok.com");
    expect(family.blockedDomains).not.toContain("youtube.com");
    expect(family.blockedDomains).toContain("pornhub.com");
    expect(family.blockedDomains).toContain("bet365.com");
  });
});
