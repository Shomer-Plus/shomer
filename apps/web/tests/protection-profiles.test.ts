import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  GOOGLE_NO_IMAGES_DOMAINS,
  PROTECTION_PROFILES,
  applyProtectionProfileToPatch,
  resolveProtectionProfile,
  type ProtectionProfileId,
} from "@/lib/domain/protection-profiles";
import { getDbPool } from "@/lib/server/db";
import {
  createHouseholdService,
  createPostgresHouseholdService,
} from "@/lib/server/household-service";
import type { ShomerDatabase, StorageAdapter } from "@/lib/server/household-types";

function createMemoryStorage(): StorageAdapter {
  let db: ShomerDatabase = {
    families: [],
    sessions: [],
    devices: [],
    pairingCodes: [],
    requests: [],
  };
  return {
    async read() {
      return structuredClone(db);
    },
    async write(next) {
      db = structuredClone(next);
    },
    async update(mutator) {
      const clone = structuredClone(db);
      const result = await mutator(clone);
      db = clone;
      return result;
    },
  };
}

describe("Slice 1 — Pure Domain Seam: lib/domain/protection-profiles", () => {
  it("resolves kosher_business with WhatsApp/Waze/Banks/Bit, no social media, Google No-Images, and WhatsApp Channels blocked", () => {
    const profile = resolveProtectionProfile("kosher_business");

    expect(profile.id).toBe("kosher_business");
    expect(profile.level).toBe("kosher");
    expect(profile.hideAppStore).toBe(true);
    expect(profile.blockGoogleImages).toBe(true);
    expect(profile.blockWhatsAppChannels).toBe(true);
    expect(profile.enforceSafeSearch).toBe(true);

    // Essential business apps allowed
    expect(profile.allowedAppIds).toEqual(
      expect.arrayContaining(["whatsapp", "waze", "bit", "bank-leumi", "bank-hapoalim"])
    );
    // Social / video distractions must NOT be allowed
    expect(profile.allowedAppIds).not.toContain("youtube");
    expect(profile.allowedAppIds).not.toContain("tiktok");
    expect(profile.allowedAppIds).not.toContain("instagram");
    expect(profile.allowedAppIds).not.toContain("koshertube");

    // Google No-Images domains enforced
    expect(profile.blockedImageDomains).toEqual(
      expect.arrayContaining([...GOOGLE_NO_IMAGES_DOMAINS])
    );
    expect(profile.enabledCategories).toEqual(
      expect.arrayContaining(["adult", "gambling", "social", "video", "malware", "phishing"])
    );
  });

  it("allows KosherTube when explicitly opted in without unblocking standard YouTube", () => {
    const profile = resolveProtectionProfile("kosher_business", { allowKosherTube: true });

    expect(profile.allowedAppIds).toContain("koshertube");
    expect(profile.allowedAppIds).not.toContain("youtube");
    expect(profile.customAllowlist).toContain("koshertube.com");
    expect(profile.customBlocklist).toContain("youtube.com");
    expect(profile.customBlocklist).toContain("youtu.be");
  });

  it("resolves family_safe and strict_kids with distinct, documented strictness rules", () => {
    const family = resolveProtectionProfile("family_safe");
    const kids = resolveProtectionProfile("strict_kids");

    expect(family.level).toBe("family");
    expect(family.hideAppStore).toBe(false);
    expect(family.blockGoogleImages).toBe(false);
    expect(family.enforceSafeSearch).toBe(true);

    expect(kids.level).toBe("strict");
    expect(kids.hideAppStore).toBe(true);
    expect(kids.blockGoogleImages).toBe(true);
    expect(kids.blockWhatsAppChannels).toBe(true);
    expect(kids.enabledCategories).toContain("social");
  });

  it("exposes catalog metadata for all 4 canonical Protection Profiles", () => {
    const ids: ProtectionProfileId[] = ["kosher_business", "family_safe", "strict_kids", "custom"];
    expect(PROTECTION_PROFILES.map((p) => p.id)).toEqual(ids);
    for (const entry of PROTECTION_PROFILES) {
      expect(entry.labelHe.length).toBeGreaterThan(2);
      expect(entry.labelEn.length).toBeGreaterThan(2);
    }
  });

  it("produces a PolicyPatch from a Protection Profile preset", () => {
    const patch = applyProtectionProfileToPatch("kosher_business", { allowKosherTube: true });
    expect(patch.profilePreset).toBe("kosher_business");
    expect(patch.allowKosherTube).toBe(true);
    expect(patch.level).toBe("kosher");
    expect(patch.blockGoogleImages).toBe(true);
    expect(patch.blockWhatsAppChannels).toBe(true);
    expect(patch.allowedAppIds).toContain("koshertube");
  });
});

describe("Slice 1 — Service Seam: HouseholdService Protection Profile persistence & Policy Lock", () => {
  it("applies kosher_business preset and enforces time_delay Policy Lock when weakening to family_safe", async () => {
    const svc = createHouseholdService(createMemoryStorage());
    const fam = await svc.registerFamily("kosher-biz@shomer.app", "SecretPass123", "עסק כשר");
    const code = await svc.createPairingCode(fam.id, "Galaxy S26 Business", "android");
    const { device } = await svc.pairDevice(code.code);

    // Apply Kosher Business with KosherTube + lock with 24h time_delay
    const locked = await svc.updateDevicePolicy(fam.id, device.id, {
      profilePreset: "kosher_business",
      allowKosherTube: true,
      lockMode: "time_delay",
      delayHours: 24,
    });

    expect(locked.policy.profilePreset).toBe("kosher_business");
    expect(locked.policy.allowKosherTube).toBe(true);
    expect(locked.policy.level).toBe("kosher");
    expect(locked.policy.blockGoogleImages).toBe(true);
    expect(locked.policy.blockWhatsAppChannels).toBe(true);
    expect(locked.policy.allowedAppIds).toContain("koshertube");
    expect(locked.policy.customBlocklist).toContain("youtube.com");

    // Weakening to family_safe while under time_delay MUST be blocked by cooldown!
    await expect(
      svc.updateDevicePolicy(fam.id, device.id, {
        profilePreset: "family_safe",
      })
    ).rejects.toMatchObject({
      code: "TIME_DELAY_COOLDOWN",
      status: 403,
    });

    // Confirm device policy was NOT weakened
    const stillLocked = await svc.getDevice(fam.id, device.id);
    expect(stillLocked?.policy.profilePreset).toBe("kosher_business");
    expect(stillLocked?.policy.level).toBe("kosher");
    expect(stillLocked?.policy.unlockAvailableAt).toBeTruthy();
  });

  const pgUrl = process.env.DATABASE_URL?.trim();
  it.skipIf(!pgUrl)(
    "persists kosher_business preset and enforces Policy Lock in real PostgreSQL",
    async () => {
      const pgSvc = createPostgresHouseholdService(getDbPool(pgUrl!));
      const email = `slice1-${crypto.randomBytes(4).toString("hex")}@shomer.app`;
      const fam = await pgSvc.registerFamily(email, "StrongPass123!", "Postgres Kosher Biz");
      const code = await pgSvc.createPairingCode(fam.id, "iPhone 16 Business", "ios");
      const { device } = await pgSvc.pairDevice(code.code);

      const updated = await pgSvc.updateDevicePolicy(fam.id, device.id, {
        profilePreset: "kosher_business",
        allowKosherTube: true,
        lockMode: "time_delay",
        delayHours: 24,
      });

      expect(updated.policy.profilePreset).toBe("kosher_business");
      expect(updated.policy.allowKosherTube).toBe(true);
      expect(updated.policy.blockGoogleImages).toBe(true);
      expect(updated.policy.customBlocklist).toContain("youtube.com");

      await expect(
        pgSvc.updateDevicePolicy(fam.id, device.id, { profilePreset: "family_safe" })
      ).rejects.toMatchObject({ code: "TIME_DELAY_COOLDOWN", status: 403 });
    }
  );
});
