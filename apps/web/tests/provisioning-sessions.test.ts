import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  defaultEnforcementModeForPlatform,
  evaluateProvisioningTokenState,
} from "@/lib/domain/provisioning";
import { getDbPool } from "@/lib/server/db";
import { createPostgresHouseholdService } from "@/lib/server/household-service";
import { createPostgresResellerService } from "@/lib/server/reseller-service";

describe("Slice 3 — Pure Domain Seam: lib/domain/provisioning", () => {
  it("maps each provisioning platform to its canonical EnforcementMode", () => {
    expect(defaultEnforcementModeForPlatform("ios_supervised")).toBe("supervised_mdm");
    expect(defaultEnforcementModeForPlatform("android_device_owner")).toBe("device_owner");
    expect(defaultEnforcementModeForPlatform("windows")).toBe("dns_only");
  });

  it("evaluates pending, expired, and already-enrolled token states accurately", () => {
    const now = Date.parse("2026-12-14T15:00:00.000Z");
    expect(
      evaluateProvisioningTokenState(
        { status: "pending", expiresAt: "2026-12-14T15:30:00.000Z" },
        now
      )
    ).toBe("valid");
    expect(
      evaluateProvisioningTokenState(
        { status: "pending", expiresAt: "2026-12-14T14:59:59.000Z" },
        now
      )
    ).toBe("expired");
    expect(
      evaluateProvisioningTokenState(
        { status: "enrolled", expiresAt: "2026-12-14T15:30:00.000Z" },
        now
      )
    ).toBe("already_used");
  });
});

describe("Slice 3 — Service Seam: Provisioning Sessions & Customer Detach in PostgreSQL", () => {
  const pgUrl = process.env.DATABASE_URL?.trim();

  it.skipIf(!pgUrl)(
    "creates a Provisioning Session, enrolls once, rejects replay/expiry, and detaches to direct B2C preserving Devices",
    async () => {
      const pool = getDbPool(pgUrl!);
      const resellerSvc = createPostgresResellerService(pool);
      const householdSvc = createPostgresHouseholdService(pool);
      const suffix = crypto.randomBytes(4).toString("hex");

      const { reseller, operator } = await resellerSvc.registerReseller({
        name: `Provision Shop ${suffix}`,
        slug: `prov-shop-${suffix}`,
        contactEmail: `prov-${suffix}@shomer.app`,
        adminEmail: `prov-admin-${suffix}@shomer.app`,
        adminPassword: "ShopPassword123!",
        seatQuota: 10,
      });

      const household = await resellerSvc.createManagedHousehold(operator, {
        email: `walkin-${suffix}@shomer.app`,
        password: "WalkinPassword123!",
        name: "Walk-In Kosher Business",
        accountType: "personal",
      });

      // Create Provisioning Session with kosher_business preset
      const created = await resellerSvc.createProvisioningSession(operator, {
        householdId: household.id,
        platform: "android_device_owner",
        profilePreset: "kosher_business",
        deviceName: "Galaxy S26 Kosher",
      });

      expect(created.rawToken.startsWith("shmr_prov_")).toBe(true);
      expect(created.session.status).toBe("pending");
      expect(created.session.enforcementMode).toBe("device_owner");
      expect(created.session.profilePreset).toBe("kosher_business");

      // Consume token once -> creates Device with kosher_business profile
      const enrolled = await resellerSvc.enrollWithProvisioningToken(created.rawToken);
      expect(enrolled.device.familyId).toBe(household.id);
      expect(enrolled.device.platform).toBe("android");
      expect(enrolled.device.policy.profilePreset).toBe("kosher_business");
      expect(enrolled.device.policy.blockGoogleImages).toBe(true);
      expect(enrolled.device.policy.blockWhatsAppChannels).toBe(true);
      expect(enrolled.deviceToken.startsWith("shmr_tok_")).toBe(true);
      expect(enrolled.session.status).toBe("enrolled");

      // Replaying the same token MUST fail with 409
      await expect(
        resellerSvc.enrollWithProvisioningToken(created.rawToken)
      ).rejects.toMatchObject({
        code: "PROVISIONING_ALREADY_USED",
        status: 409,
      });

      // Expired session MUST fail with 410
      const expired = await resellerSvc.createProvisioningSession(operator, {
        householdId: household.id,
        platform: "ios_supervised",
        profilePreset: "kosher_business",
        deviceName: "Expired iPhone",
        ttlMinutes: -5,
      });
      await expect(
        resellerSvc.enrollWithProvisioningToken(expired.rawToken)
      ).rejects.toMatchObject({
        code: "PROVISIONING_EXPIRED",
        status: 410,
      });

      // Household Owner detaches from Reseller -> becomes direct B2C without losing Device!
      const detached = await resellerSvc.detachHouseholdFromReseller(household.id);
      expect(detached).toBe(true);

      const summaryAfter = await resellerSvc.getResellerSummary(operator, reseller.id);
      expect(summaryAfter.households.map((h) => h.id)).not.toContain(household.id);

      const devicesAfter = await householdSvc.listDevices(household.id);
      expect(devicesAfter.map((d) => d.id)).toContain(enrolled.device.id);
    }
  );
});
