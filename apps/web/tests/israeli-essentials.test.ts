import { describe, expect, it } from "vitest";
import {
  ALL_ISRAELI_ESSENTIAL_DOMAINS,
  ISRAELI_ESSENTIAL_CATEGORIES,
  isIsraeliEssentialDomain,
} from "../lib/domain/israeli-essentials";
import {
  GOOGLE_NO_IMAGES_DOMAINS,
  STANDARD_YOUTUBE_DOMAINS,
  resolveProtectionProfile,
} from "../lib/domain/protection-profiles";

describe("Israeli Essentials Allowlist", () => {
  it("covers all 5 essential Israeli service categories", () => {
    const ids = ISRAELI_ESSENTIAL_CATEGORIES.map((c) => c.id);
    expect(ids).toEqual([
      "banking",
      "payments",
      "healthcare",
      "government",
      "navigation_transit",
    ]);
    expect(ALL_ISRAELI_ESSENTIAL_DOMAINS.length).toBeGreaterThanOrEqual(20);
  });

  it("matches exact domains and subdomains cleanly", () => {
    expect(isIsraeliEssentialDomain("leumi.co.il")).toBe(true);
    expect(isIsraeliEssentialDomain("hb2.bankleumi.co.il")).toBe(false);
    expect(isIsraeliEssentialDomain("online.bankhapoalim.co.il")).toBe(true);
    expect(isIsraeliEssentialDomain("my.gov.il")).toBe(true);
    expect(isIsraeliEssentialDomain("m.waze.com")).toBe(true);
    expect(isIsraeliEssentialDomain("youtube.com")).toBe(false);
  });

  it("never collides with blocked image or YouTube domains in any profile", () => {
    const kosher = resolveProtectionProfile("kosher_business");
    const blocked = new Set([
      ...GOOGLE_NO_IMAGES_DOMAINS,
      ...STANDARD_YOUTUBE_DOMAINS,
      ...kosher.customBlocklist,
    ]);
    for (const essential of ALL_ISRAELI_ESSENTIAL_DOMAINS) {
      expect(blocked.has(essential)).toBe(false);
    }
  });
});
