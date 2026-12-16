import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FILTERING_MODE_OPTIONS,
  VALID_FILTERING_MODES,
  isFilteringModeLoosening,
  isValidFilteringMode,
  type FilteringMode,
} from "@/lib/domain/filtering-mode";
import {
  _resetCommunityFeedForTest,
  _setCommunityFeedForTest,
  isBlockedByCommunityFeed,
  matchDomainInSet,
  parseDomainListText,
} from "@/lib/server/community-doh-cache";
import {
  defaultPolicy,
  evaluateDeviceSelfPolicyPatch,
  evaluatePolicyUpdate,
  hashSecret,
  validatePolicyPatch,
} from "@/lib/server/policy-utils";

describe("ADR-0021 Dual Filtering Modes — Domain", () => {
  it("validates only the 3 canonical filtering modes", () => {
    expect(VALID_FILTERING_MODES).toEqual([
      "local_on_device",
      "cloud_zero_log_doh",
      "cloud_deep_proxy",
    ]);
    expect(FILTERING_MODE_OPTIONS).toHaveLength(3);
    expect(isValidFilteringMode("local_on_device")).toBe(true);
    expect(isValidFilteringMode("cloud_zero_log_doh")).toBe(true);
    expect(isValidFilteringMode("cloud_deep_proxy")).toBe(true);
    expect(isValidFilteringMode("cloud_mitm")).toBe(false);
    expect(isValidFilteringMode("")).toBe(false);
    expect(isValidFilteringMode(null)).toBe(false);
  });

  it("classifies all 9 filtering mode strictness transitions accurately", () => {
    const cases: Array<[FilteringMode, FilteringMode, boolean]> = [
      ["local_on_device", "local_on_device", false],
      ["local_on_device", "cloud_zero_log_doh", false],
      ["local_on_device", "cloud_deep_proxy", false],
      ["cloud_zero_log_doh", "cloud_zero_log_doh", false],
      ["cloud_zero_log_doh", "cloud_deep_proxy", false],
      ["cloud_zero_log_doh", "local_on_device", true],
      ["cloud_deep_proxy", "cloud_deep_proxy", false],
      ["cloud_deep_proxy", "cloud_zero_log_doh", true],
      ["cloud_deep_proxy", "local_on_device", true],
    ];
    for (const [from, to, expected] of cases) {
      expect(isFilteringModeLoosening(from, to)).toBe(expected);
    }
  });
});

describe("ADR-0021 Dual Filtering Modes — Policy Validation & Guardian Lock", () => {
  it("validates filteringMode and enforces HTTPS on customProxyUrl", () => {
    expect(validatePolicyPatch({ filteringMode: "cloud_zero_log_doh" }).filteringMode).toBe(
      "cloud_zero_log_doh"
    );
    expect(() => validatePolicyPatch({ filteringMode: "invalid_mode" })).toThrow(/Invalid filteringMode/i);

    expect(
      validatePolicyPatch({ customProxyUrl: "https://proxy.my-home.example:8443/doh" }).customProxyUrl
    ).toBe("https://proxy.my-home.example:8443/doh");
    expect(validatePolicyPatch({ customProxyUrl: "" }).customProxyUrl).toBeNull();
    expect(validatePolicyPatch({ customProxyUrl: null }).customProxyUrl).toBeNull();
    expect(() => validatePolicyPatch({ customProxyUrl: "http://insecure.example.com" })).toThrow(
      /HTTPS/i
    );
  });

  it("requires Guardian PIN to modify filteringMode on guardian_pin locked devices", () => {
    const pin = "482910";
    const lockedCloud = {
      ...defaultPolicy(),
      level: "family" as const,
      lockMode: "guardian_pin" as const,
      guardianPinHash: hashSecret(pin),
      filteringMode: "cloud_zero_log_doh" as const,
    };

    // Modifying filteringMode without PIN is rejected
    expect(() =>
      evaluatePolicyUpdate(lockedCloud, { filteringMode: "local_on_device" })
    ).toThrow(/PIN/i);

    // Providing valid PIN allows the change
    const unlocked = evaluatePolicyUpdate(
      lockedCloud,
      { filteringMode: "local_on_device" },
      pin
    );
    expect(unlocked.kind).toBe("apply");
    if (unlocked.kind === "apply") {
      expect(unlocked.nextPolicy.filteringMode).toBe("local_on_device");
    }
  });

  it("allows tightening filteringMode immediately under time_delay but triggers cooldown on loosening", () => {
    const localDelayed = {
      ...defaultPolicy(),
      level: "strict" as const,
      lockMode: "time_delay" as const,
      delayHours: 12,
      filteringMode: "local_on_device" as const,
      unlockAvailableAt: null,
    };

    // Tightening local -> cloud_zero_log_doh applies immediately without cooldown
    const tightened = evaluatePolicyUpdate(localDelayed, { filteringMode: "cloud_zero_log_doh" });
    expect(tightened.kind).toBe("apply");
    if (tightened.kind === "apply") {
      expect(tightened.nextPolicy.filteringMode).toBe("cloud_zero_log_doh");
    }

    // Loosening cloud_zero_log_doh -> local_on_device triggers time_delay cooldown
    const cloudDelayed = { ...localDelayed, filteringMode: "cloud_zero_log_doh" as const };
    const loosened = evaluatePolicyUpdate(cloudDelayed, { filteringMode: "local_on_device" });
    expect(loosened.kind).toBe("cooldown");
  });

  it("allows device 2-way PATCH of filteringMode when unlocked and blocks when locked", () => {
    const unlocked = defaultPolicy();
    const updated = evaluateDeviceSelfPolicyPatch(unlocked, {
      filteringMode: "cloud_zero_log_doh",
    });
    expect(updated.filteringMode).toBe("cloud_zero_log_doh");

    const locked = {
      ...unlocked,
      lockMode: "guardian_pin" as const,
      guardianPinHash: hashSecret("123456"),
    };
    expect(() =>
      evaluateDeviceSelfPolicyPatch(locked, { filteringMode: "cloud_zero_log_doh" })
    ).toThrow(/locked/i);
  });
});

describe("ADR-0021 RAM-Only Zero-Log Community DoH Cache", () => {
  afterEach(() => {
    _resetCommunityFeedForTest();
    vi.restoreAllMocks();
  });

  it("parses HaGeZi plain-text & hosts-file formats while skipping comments and capping size", () => {
    const sample = [
      "# HaGeZi NSFW comment",
      "! Adblock comment",
      "",
      "bad-adult-site.example.",
      "0.0.0.0   gamble-den.test  ",
      "127.0.0.1 casino.example.org",
      "not a valid domain!!!",
    ].join("\n");

    const parsed = parseDomainListText(sample, 10);
    expect(parsed.has("bad-adult-site.example")).toBe(true);
    expect(parsed.has("gamble-den.test")).toBe(true);
    expect(parsed.has("casino.example.org")).toBe(true);
    expect(parsed.size).toBe(3);

    const capped = parseDomainListText(sample, 2);
    expect(capped.size).toBe(2);
  });

  it("matches exact domains and subdomains with strict zero console logging", () => {
    _setCommunityFeedForTest("adult", ["adult-feed-only.example"]);
    _setCommunityFeedForTest("gambling", ["betting-feed.example"]);

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(matchDomainInSet("cdn.sub.adult-feed-only.example.", new Set(["adult-feed-only.example"]))).toBe(true);
    expect(isBlockedByCommunityFeed("media.adult-feed-only.example", { adult: true, gambling: false })).toBe(true);
    expect(isBlockedByCommunityFeed("media.adult-feed-only.example", { adult: false, gambling: true })).toBe(false);
    expect(isBlockedByCommunityFeed("live.betting-feed.example", { adult: true, gambling: true })).toBe(true);
    expect(isBlockedByCommunityFeed("wikipedia.org", { adult: true, gambling: true })).toBe(false);

    // Zero-Log Guarantee: no queried domain is ever logged to stdout/stderr
    expect(logSpy).not.toHaveBeenCalled();
    expect(infoSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
