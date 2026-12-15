import { describe, expect, it } from "vitest";
import { deriveEffectiveDnsFilter } from "@/lib/domain/effective-blocklist";
import { DEFAULT_SCHEDULE_PRESETS } from "@/lib/domain/schedules";

describe("deriveEffectiveDnsFilter", () => {
  it("blocks TikTok, Instagram, YouTube, DoH bypasses & VPNs for kosher level", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "kosher",
      blockGoogleImages: true,
      enforceSafeSearch: true,
    });

    expect(filter.blockedDomains).toContain("tiktok.com");
    expect(filter.blockedDomains).toContain("vm.tiktok.com");
    expect(filter.blockedDomains).toContain("instagram.com");
    expect(filter.blockedDomains).toContain("youtube.com");
    expect(filter.blockedDomains).toContain("youtubei.googleapis.com");
    expect(filter.blockedDomains).toContain("images.google.com");
    expect(filter.blockedDomains).toContain("use-application-dns.net");
    expect(filter.blockedDomains).toContain("dns.google");
    expect(filter.blockedDomains).toContain("nordvpn.com");
    // Never fail-open to Quad9 (9.9.9.9) which doesn't block adult content!
    expect(filter.upstreamDns).toEqual(["1.1.1.3", "94.140.14.15", "185.228.168.168"]);
    expect(filter.upstreamDns).not.toContain("9.9.9.9");
    expect(filter.enforceSafeSearch).toBe(true);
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

  it("unblocks TikTok and YouTube when switching down to basic or family level while keeping adult-safe upstreams", () => {
    const basic = deriveEffectiveDnsFilter({
      level: "basic",
      enabledCategories: ["adult", "malware", "phishing"],
      blockGoogleImages: false,
      customBlocklist: [],
    });
    expect(basic.blockedDomains).not.toContain("tiktok.com");
    expect(basic.blockedDomains).not.toContain("youtube.com");
    expect(basic.upstreamDns).toEqual(["1.1.1.3", "94.140.14.15", "185.228.168.168"]);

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

  it("enforces continuous Shabbat schedule (Friday 23:00 and Saturday 11:00) on family devices", () => {
    const shabbatEnabled = DEFAULT_SCHEDULE_PRESETS.map((s) =>
      s.id === "shabbat_quiet" ? { ...s, enabled: true } : s
    );

    // Friday 23:00 (day=5) — previously broken!
    const fridayNight = new Date(2026, 11, 18, 23, 0, 0);
    const friFilter = deriveEffectiveDnsFilter(
      { level: "family", schedules: shabbatEnabled },
      fridayNight
    );
    expect(friFilter.fullLockActive).toBe(true);
    expect(friFilter.blockedDomains).toContain("tiktok.com");

    // Saturday 11:00 (day=6) — previously broken!
    const satMorning = new Date(2026, 11, 19, 11, 0, 0);
    const satFilter = deriveEffectiveDnsFilter(
      { level: "family", schedules: shabbatEnabled },
      satMorning
    );
    expect(satFilter.fullLockActive).toBe(true);
    expect(satFilter.blockedDomains).toContain("youtube.com");

    // Sunday 11:00 (day=0) — Shabbat ended!
    const sundayMorning = new Date(2026, 11, 20, 11, 0, 0);
    const sunFilter = deriveEffectiveDnsFilter(
      { level: "family", schedules: shabbatEnabled },
      sundayMorning
    );
    expect(sunFilter.fullLockActive).toBe(false);
    expect(sunFilter.blockedDomains).not.toContain("tiktok.com");
  });
});
