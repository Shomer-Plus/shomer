import { describe, expect, it } from "vitest";
import {
  inspectDomainAcrossTiers,
  normalizeLookupInput,
} from "../lib/domain/domain-lookup";

describe("Domain Transparency Lookup (Issue #191)", () => {
  it("normalizes URLs with schemes, paths, and trailing dots cleanly", () => {
    expect(normalizeLookupInput("https://www.TikTok.com/feed/")).toBe("www.tiktok.com");
    expect(normalizeLookupInput("dirshu.co.il.")).toBe("dirshu.co.il");
  });

  it("blocks TikTok across strict/kosher and allows gov.il across all tiers", () => {
    const tiktok = inspectDomainAcrossTiers("tiktok.com");
    expect(tiktok.isValid).toBe(true);
    expect(tiktok.verdicts.find((v) => v.tierId === "kosher")?.blocked).toBe(true);
    expect(tiktok.verdicts.find((v) => v.tierId === "strict")?.blocked).toBe(true);

    const gov = inspectDomainAcrossTiers("gov.il");
    expect(gov.isValid).toBe(true);
    expect(gov.verdicts.every((v) => !v.blocked)).toBe(true);
  });

  it("flags IDN homograph phishing domains across all tiers", () => {
    const phish = inspectDomainAcrossTiers("xn--pple-43d.google-login.com");
    expect(phish.isValid).toBe(true);
    expect(phish.idnWarning).toBe(true);
    expect(phish.verdicts.every((v) => v.blocked)).toBe(true);
  });

  it("rejects malformed non-domain inputs cleanly", () => {
    expect(inspectDomainAcrossTiers("not a domain").isValid).toBe(false);
  });
});
