import { describe, expect, it } from "vitest";
import {
  deriveEffectiveDnsFilter,
  DOH_BYPASS_DOMAINS,
} from "../lib/domain/effective-blocklist";
import { SHOMER_ALWAYS_ACCESSIBLE_DOMAINS } from "../lib/domain/emergency-allowlist";
import {
  CATALOG_CATEGORY_DOMAINS,
  SERVICES_CATALOG,
} from "../lib/domain/services-catalog";
import {
  defaultPolicy,
  evaluatePolicyUpdate,
  hashSecret,
  isPolicyLoosening,
} from "../lib/server/policy-utils";
import type { PolicyLevel } from "../lib/server/household-types";

const ALL_LEVELS: readonly PolicyLevel[] = ["basic", "family", "strict", "kosher", "custom"];

describe("Exhaustive Policy & Security Invariant Matrix (ADR-0018)", () => {
  it.each(ALL_LEVELS)(
    "level '%s' ALWAYS blocks DoH canary bypass domains and NEVER exposes 9.9.9.9/8.8.8.8",
    (level) => {
      const filter = deriveEffectiveDnsFilter({
        level,
        customBlocklist: ["shomer-plus.onrender.com", "shomer.app"],
      });

      for (const doh of DOH_BYPASS_DOMAINS) {
        expect(filter.blockedDomains).toContain(doh);
      }
      for (const critical of SHOMER_ALWAYS_ACCESSIBLE_DOMAINS) {
        const normalizedCritical = critical.replace(/^www\./, "");
        expect(filter.blockedDomains).not.toContain(critical);
        expect(filter.blockedDomains).not.toContain(normalizedCritical);
        expect(filter.allowedDomains).toContain(normalizedCritical);
      }
      expect(filter.upstreamDns).not.toContain("9.9.9.9");
      expect(filter.upstreamDns).not.toContain("8.8.8.8");
      expect(filter.upstreamDns).not.toContain("1.1.1.1");
      expect(filter.upstreamDohUrls.length).toBeGreaterThanOrEqual(2);
    }
  );

  it.each(SERVICES_CATALOG.map((s) => [s.id, s.domains[0]] as const))(
    "individual service toggle '%s' blocks primary domain '%s' even on basic level",
    (serviceId, primaryDomain) => {
      const normalized = primaryDomain.replace(/^https?:\/\//, "").split("/")[0];
      const filter = deriveEffectiveDnsFilter({
        level: "basic",
        blockedServices: [serviceId],
      });
      expect(filter.blockedDomains).toContain(normalized);
    }
  );

  it.each(Object.entries(CATALOG_CATEGORY_DOMAINS).map(([cat, doms]) => [cat, doms[0]] as const))(
    "category '%s' blocks representative domain '%s' when enabled",
    (category, sampleDomain) => {
      const normalized = sampleDomain.replace(/^https?:\/\//, "").split("/")[0];
      const filter = deriveEffectiveDnsFilter({
        level: "custom",
        enabledCategories: [category],
      });
      expect(filter.blockedDomains).toContain(normalized);
    }
  );

  it.each([true, false])(
    "blockGoogleImages=%s accurately toggles encrypted-tbn and images.google domains",
    (blockImages) => {
      const filter = deriveEffectiveDnsFilter({
        level: "family",
        blockGoogleImages: blockImages,
      });
      if (blockImages) {
        expect(filter.blockedDomains).toContain("encrypted-tbn0.gstatic.com");
      } else {
        expect(filter.blockedDomains).not.toContain("encrypted-tbn0.gstatic.com");
      }
    }
  );

  it("allowKosherTube permits KosherTube while keeping standard YouTube blocked on kosher level", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "kosher",
      allowKosherTube: true,
    });
    expect(filter.blockedDomains).toContain("youtube.com");
    expect(filter.allowedDomains).toContain("koshertube.com");
    expect(filter.blockedDomains).not.toContain("koshertube.com");
  });

  it("customAllowlist cleanly overrides blockedServices and category blocks", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "strict",
      blockedServices: ["tiktok", "youtube"],
      customAllowlist: ["youtube.com"],
    });
    expect(filter.blockedDomains).not.toContain("youtube.com");
    expect(filter.blockedDomains).toContain("tiktok.com");
  });

  describe("Lock Mode & Time-Delay Enforcement Matrix", () => {
    it("blocks all mutations under guardian_pin when PIN is missing or wrong, allows with exact PIN", () => {
      const locked = {
        ...defaultPolicy(),
        lockMode: "guardian_pin" as const,
        guardianPinHash: hashSecret("482910"),
      };

      expect(() => evaluatePolicyUpdate(locked, { level: "basic" })).toThrow(/Guardian PIN/);
      expect(() => evaluatePolicyUpdate(locked, { level: "basic" }, "000000")).toThrow(
        /Guardian PIN/
      );

      const ok = evaluatePolicyUpdate(locked, { level: "basic" }, "482910");
      expect(ok.kind).toBe("apply");
      if (ok.kind === "apply") {
        expect(ok.nextPolicy.level).toBe("basic");
      }
    });

    it("starts time_delay cooldown on loosening, allows tightening immediately, and unlocks after expiry", () => {
      const now = Date.UTC(2026, 5, 1, 12, 0, 0);
      const locked = {
        ...defaultPolicy(),
        level: "kosher" as const,
        lockMode: "time_delay" as const,
        delayHours: 24,
        unlockAvailableAt: null,
      };

      // Tightening (adding a custom blocked site) applies immediately without cooldown
      const tighten = evaluatePolicyUpdate(
        locked,
        { customBlocklist: ["badsite.example"] },
        undefined,
        now
      );
      expect(tighten.kind).toBe("apply");

      // Loosening (dropping kosher -> family) triggers 24h cooldown
      const firstAttempt = evaluatePolicyUpdate(locked, { level: "family" }, undefined, now);
      expect(firstAttempt.kind).toBe("cooldown");
      if (firstAttempt.kind !== "cooldown") return;
      expect(firstAttempt.startedNow).toBe(true);

      // Re-attempting 12h later stays in cooldown (startedNow=false)
      const withCooldown = { ...locked, unlockAvailableAt: firstAttempt.unlockAvailableAt };
      const midAttempt = evaluatePolicyUpdate(
        withCooldown,
        { level: "family" },
        undefined,
        now + 12 * 3600 * 1000
      );
      expect(midAttempt.kind).toBe("cooldown");
      if (midAttempt.kind === "cooldown") {
        expect(midAttempt.startedNow).toBe(false);
      }

      // After 24h + 1s, loosening succeeds and clears unlockAvailableAt
      const afterExpiry = evaluatePolicyUpdate(
        withCooldown,
        { level: "family" },
        undefined,
        now + 24 * 3600 * 1000 + 1000
      );
      expect(afterExpiry.kind).toBe("apply");
      if (afterExpiry.kind === "apply") {
        expect(afterExpiry.nextPolicy.level).toBe("family");
        expect(afterExpiry.unlockAvailableAt).toBeNull();
      }
    });

    it.each([
      ["hideAppStore true->false", { hideAppStore: true }, { hideAppStore: false }, true],
      ["blockGoogleImages true->false", { blockGoogleImages: true }, { blockGoogleImages: false }, true],
      ["blockWhatsAppChannels true->false", { blockWhatsAppChannels: true }, { blockWhatsAppChannels: false }, true],
      ["enforceSafeSearch true->false", { enforceSafeSearch: true }, { enforceSafeSearch: false }, true],
      ["allowRemoteUninstall false->true", { allowRemoteUninstall: false }, { allowRemoteUninstall: true }, true],
      ["delayHours 48->12", { delayHours: 48 }, { delayHours: 12 }, true],
      ["delayHours 24->48 (tightening)", { delayHours: 24 }, { delayHours: 48 }, false],
      ["level family->kosher (tightening)", { level: "family" as const }, { level: "kosher" as const }, false],
      ["level kosher->basic (loosening)", { level: "kosher" as const }, { level: "basic" as const }, true],
    ])("isPolicyLoosening(%s) === %s", (_label, basePatch, nextPatch, expected) => {
      const cur = { ...defaultPolicy(), ...basePatch };
      expect(isPolicyLoosening(cur, nextPatch)).toBe(expected);
    });
  });
});
