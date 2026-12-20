import { describe, expect, it } from "vitest";
import {
  deriveEffectiveDnsFilter,
  evaluateDomainAgainstFilter,
} from "@/lib/domain/effective-blocklist";
import {
  ANDROID_APP_STORE_PACKAGES,
  deriveGoogleTabGuard,
  resolveAllowedAndroidPackages,
  resolveBlockedAndroidPackages,
  resolveServiceStatus,
  SERVICES_BY_ID,
  SERVICES_CATALOG,
  toggleServiceAccess,
} from "@/lib/domain/services-catalog";
import {
  defaultPolicy,
  evaluatePolicyUpdate,
  isPolicyLoosening,
  toPublicDevice,
  validatePolicyPatch,
} from "@/lib/server/policy-utils";
import type { DevicePolicy, FamilyDevice } from "@/lib/server/household-types";

const NOW = new Date("2026-03-04T10:00:00Z");

describe("Golden Rule: explicit user allow ALWAYS wins (allowedServices)", () => {
  it("catalog contains Netflix, YouTube, TikTok, Instagram and Play Store with domains & packages", () => {
    expect(SERVICES_BY_ID.netflix.domains).toEqual(
      expect.arrayContaining(["netflix.com", "nflxvideo.net", "nflximg.net"])
    );
    expect(SERVICES_BY_ID.netflix.androidPackages).toContain("com.netflix.mediaclient");
    expect(SERVICES_BY_ID.youtube.androidPackages).toContain("com.google.android.youtube");
    expect(SERVICES_BY_ID.play_store.androidPackages).toContain("com.android.vending");
    const ids = SERVICES_CATALOG.map((s) => s.id);
    expect(ids).toEqual(
      expect.arrayContaining(["youtube", "netflix", "tiktok", "instagram", "play_store"])
    );
  });

  it.each([
    ["youtube", "youtube.com", "com.google.android.youtube"],
    ["netflix", "netflix.com", "com.netflix.mediaclient"],
  ] as const)(
    "kosher + allowedServices=[%s] unblocks %s at DNS and %s at app level",
    (serviceId, domain, pkg) => {
      const policy = { level: "kosher", allowedServices: [serviceId], hideAppStore: true };

      // Baseline sanity: kosher blocks it without the override
      const baseline = deriveEffectiveDnsFilter({ level: "kosher" }, NOW);
      expect(baseline.blockedDomains).toContain(domain);
      expect(resolveBlockedAndroidPackages({ level: "kosher" })).toContain(pkg);

      const filter = deriveEffectiveDnsFilter(policy, NOW);
      expect(filter.allowlistOnly).toBe(true);
      expect(filter.blockedDomains).not.toContain(domain);
      expect(filter.explicitAllowedDomains).toContain(domain);
      expect(filter.allowedDomains).toContain(domain);
      for (const d of SERVICES_BY_ID[serviceId].domains) {
        expect(filter.blockedDomains).not.toContain(d);
      }
      expect(evaluateDomainAgainstFilter(domain, filter).blocked).toBe(false);
      expect(evaluateDomainAgainstFilter(`www.${domain}`, filter).blocked).toBe(false);

      expect(resolveBlockedAndroidPackages(policy)).not.toContain(pkg);
      expect(resolveAllowedAndroidPackages(policy)).toContain(pkg);
    }
  );

  it("allow wins over strict + video category + explicit blockedServices at the same time", () => {
    const policy = {
      level: "strict",
      enabledCategories: ["video", "social"],
      blockedServices: ["netflix", "tiktok"],
      allowedServices: ["netflix"],
    };
    const filter = deriveEffectiveDnsFilter(policy, NOW);
    expect(filter.blockedDomains).not.toContain("netflix.com");
    expect(filter.blockedDomains).not.toContain("nflxvideo.net");
    expect(filter.blockedDomains).toContain("tiktok.com");
    const pkgs = resolveBlockedAndroidPackages(policy);
    expect(pkgs).not.toContain("com.netflix.mediaclient");
    expect(pkgs).toContain("com.zhiliaoapp.musically");
  });

  it("allowing a service keeps ad/tracker sub-domains blocked (protective floor)", () => {
    const filter = deriveEffectiveDnsFilter(
      { level: "family", blockedServices: ["youtube"], allowedServices: ["youtube"] },
      NOW
    );
    expect(filter.blockedDomains).not.toContain("youtube.com");
    expect(filter.blockedDomains).toContain("ads.youtube.com");
    expect(evaluateDomainAgainstFilter("ads.youtube.com", filter).blocked).toBe(true);
    expect(evaluateDomainAgainstFilter("m.youtube.com", filter).blocked).toBe(false);
  });

  it("allowed play_store overrides the hideAppStore lock", () => {
    const locked = resolveBlockedAndroidPackages({ level: "family", hideAppStore: true });
    expect(locked).toContain("com.android.vending");
    const allowed = resolveBlockedAndroidPackages({
      level: "family",
      hideAppStore: true,
      allowedServices: ["play_store"],
    });
    for (const pkg of ANDROID_APP_STORE_PACKAGES) {
      expect(allowed).not.toContain(pkg);
    }
  });

  it("allowed youtube no longer forces the Google Videos tab guard via blockedServices", () => {
    const guard = deriveGoogleTabGuard({
      level: "family",
      blockedServices: ["youtube"],
      allowedServices: ["youtube"],
    });
    expect(guard.blockVideos).toBe(false);
  });

  it("ignores unknown / malformed allowedServices ids safely", () => {
    const filter = deriveEffectiveDnsFilter(
      { level: "kosher", allowedServices: ["not_a_service", " NETFLIX "] },
      NOW
    );
    expect(filter.blockedDomains).not.toContain("netflix.com");
    expect(resolveAllowedAndroidPackages({ allowedServices: ["nope"] })).toEqual([]);
  });
});

describe("Golden Rule: customAllowlist ALWAYS wins", () => {
  it.each(["shein.com", "netflix.com"])(
    "kosher (allowlistOnly) + customAllowlist=[%s] opens the site despite default-deny and categories",
    (domain) => {
      const baseline = deriveEffectiveDnsFilter({ level: "kosher" }, NOW);
      expect(evaluateDomainAgainstFilter(domain, baseline).blocked).toBe(true);

      const filter = deriveEffectiveDnsFilter(
        {
          level: "kosher",
          enabledCategories: ["video", "news_gossip", "ads_trackers"],
          blockedServices: ["shein", "netflix"],
          customAllowlist: [domain],
        },
        NOW
      );
      expect(filter.allowlistOnly).toBe(true);
      expect(filter.blockedDomains).not.toContain(domain);
      expect(filter.allowedDomains).toContain(domain);
      expect(filter.explicitAllowedDomains).toContain(domain);
      expect(evaluateDomainAgainstFilter(domain, filter)).toEqual({
        blocked: false,
        reason: "allowlist_match",
      });
    }
  );

  it("an explicitly allowed sub-domain beats a blocked parent (most-specific rule wins)", () => {
    const filter = deriveEffectiveDnsFilter(
      { level: "family", customBlocklist: ["example.com"], customAllowlist: ["docs.example.com"] },
      NOW
    );
    expect(evaluateDomainAgainstFilter("docs.example.com", filter).blocked).toBe(false);
    expect(evaluateDomainAgainstFilter("www.example.com", filter).blocked).toBe(true);
  });
});

describe("Dashboard service status & toggle transitions", () => {
  it("reports a manual override pill when a preset-blocked service is allowed", () => {
    const status = resolveServiceStatus({ level: "kosher", allowedServices: ["youtube"] }, "youtube");
    expect(status).toMatchObject({
      blocked: false,
      blockedByBaseline: true,
      overridesBaseline: true,
      reason: "allowed_override",
    });
  });

  it("explains why a service is blocked (level / category / app-store lock / explicit)", () => {
    expect(resolveServiceStatus({ level: "strict" }, "tiktok").reason).toBe("level");
    expect(resolveServiceStatus({ level: "kosher" }, "roblox").reason).toBe("level");
    expect(resolveServiceStatus({ level: "family", enabledCategories: ["gaming"] }, "roblox").reason).toBe(
      "category"
    );
    expect(resolveServiceStatus({ level: "family", hideAppStore: true }, "play_store").reason).toBe(
      "app_store_lock"
    );
    expect(resolveServiceStatus({ level: "family", blockedServices: ["spotify"] }, "spotify").reason).toBe(
      "explicit_block"
    );
    expect(resolveServiceStatus({ level: "family" }, "spotify")).toMatchObject({
      blocked: false,
      reason: "open",
    });
  });

  it("toggling a preset-blocked service to allowed records allowedServices; back to blocked clears it", () => {
    const base = { level: "kosher", blockedServices: ["netflix"], allowedServices: [] as string[] };
    const allowed = toggleServiceAccess(base, "netflix", false);
    expect(allowed).toEqual({ blockedServices: [], allowedServices: ["netflix"] });
    const reblocked = toggleServiceAccess({ ...base, ...allowed }, "netflix", true);
    expect(reblocked).toEqual({ blockedServices: [], allowedServices: [] });
  });

  it("toggling an open service to blocked records blockedServices", () => {
    expect(toggleServiceAccess({ level: "family" }, "spotify", true)).toEqual({
      blockedServices: ["spotify"],
      allowedServices: [],
    });
    expect(toggleServiceAccess({ level: "family", blockedServices: ["spotify"] }, "spotify", false)).toEqual({
      blockedServices: [],
      allowedServices: [],
    });
  });
});

describe("allowedServices persistence & policy-lock semantics", () => {
  it("validates, normalizes and de-duplicates allowedServices", () => {
    expect(validatePolicyPatch({ allowedServices: ["YouTube", "youtube", "netflix"] })).toEqual({
      allowedServices: ["youtube", "netflix"],
    });
    expect(() => validatePolicyPatch({ allowedServices: ["evil_service"] })).toThrow(/unknown service id/);
    expect(() => validatePolicyPatch({ allowedServices: "youtube" })).toThrow(/array/);
  });

  it("is backward-compatible with legacy rows that have no allowedServices", () => {
    const legacy = { ...defaultPolicy() } as DevicePolicy;
    delete legacy.allowedServices;
    const device: FamilyDevice = {
      id: "dev_1",
      familyId: "fam_1",
      name: "Phone",
      platform: "android",
      deviceTokenHash: "x",
      policyVersion: 1,
      policy: legacy,
      createdAt: NOW.toISOString(),
      lastSyncedAt: null,
    };
    expect(toPublicDevice(device).policy.allowedServices).toEqual([]);
    const outcome = evaluatePolicyUpdate(legacy, { level: "family" });
    expect(outcome.kind).toBe("apply");
    if (outcome.kind === "apply") {
      expect(outcome.nextPolicy.allowedServices).toEqual([]);
    }
  });

  it("keeps blockedServices and allowedServices mutually exclusive (allow wins on overlap)", () => {
    const current: DevicePolicy = { ...defaultPolicy(), blockedServices: ["youtube", "tiktok"] };
    const outcome = evaluatePolicyUpdate(current, {
      blockedServices: ["youtube", "tiktok"],
      allowedServices: ["youtube"],
    });
    expect(outcome.kind).toBe("apply");
    if (outcome.kind === "apply") {
      expect(outcome.nextPolicy.allowedServices).toEqual(["youtube"]);
      expect(outcome.nextPolicy.blockedServices).toEqual(["tiktok"]);
    }

    const reblock = evaluatePolicyUpdate(
      { ...defaultPolicy(), allowedServices: ["youtube"] },
      { blockedServices: ["youtube"] }
    );
    if (reblock.kind === "apply") {
      expect(reblock.nextPolicy.blockedServices).toEqual(["youtube"]);
      expect(reblock.nextPolicy.allowedServices).toEqual([]);
    }
  });

  it("treats adding an allowed service as policy loosening (time-delay lock honored)", () => {
    const current: DevicePolicy = { ...defaultPolicy(), allowedServices: [] };
    expect(isPolicyLoosening(current, { allowedServices: ["netflix"] })).toBe(true);
    expect(isPolicyLoosening({ ...current, allowedServices: ["netflix"] }, { allowedServices: [] })).toBe(
      false
    );
  });
});
