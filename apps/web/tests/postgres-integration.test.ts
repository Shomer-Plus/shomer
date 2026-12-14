import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { createPool, ensureSchema } from "@/lib/server/db";
import {
  createPostgresHouseholdService,
  ServiceError,
  type HouseholdService,
} from "@/lib/server/household-service";
import { checkRateLimit, resetRateLimits } from "@/lib/server/rate-limit";

const TEST_DB_URL =
  process.env.DATABASE_URL ?? "postgresql://shomer:shomer_dev_password@localhost:5439/shomer";

describe("PostgreSQL HouseholdService integration (Docker Postgres)", () => {
  let pool: Pool;
  let service: HouseholdService;
  const createdFamilyIds: string[] = [];

  function uniqueEmail(prefix: string): string {
    return `${prefix}-${crypto.randomBytes(4).toString("hex")}@shomer.test`;
  }

  beforeAll(async () => {
    pool = createPool(TEST_DB_URL);
    await ensureSchema(pool);
    // Calling ensureSchema twice must be idempotent
    await ensureSchema(pool);
    service = createPostgresHouseholdService(pool);
  });

  afterAll(async () => {
    if (createdFamilyIds.length > 0) {
      await pool.query(`DELETE FROM families WHERE id = ANY($1::text[])`, [createdFamilyIds]);
    }
    await pool.end();
  });

  it("registers, rejects duplicate emails, logs in, and manages revocable sessions", async () => {
    const email = uniqueEmail("pg-auth");
    const family = await service.registerFamily(email, "StrongPass2026!", "Test Family");
    createdFamilyIds.push(family.id);

    expect(family.email).toBe(email);
    expect(family.name).toBe("Test Family");

    await expect(
      service.registerFamily(email, "AnotherPass123!", "Dup")
    ).rejects.toMatchObject({ code: "EMAIL_EXISTS", status: 409 });

    const loggedIn = await service.loginFamily(email, "StrongPass2026!");
    expect(loggedIn?.id).toBe(family.id);
    expect(await service.loginFamily(email, "WrongPass!")).toBeNull();
    expect((await service.getFamilyById(family.id))?.email).toBe(email);

    // Revocable sessions
    const session = await service.createSession(family.id, 3600);
    expect((await service.validateSession(session.id))?.familyId).toBe(family.id);

    const revoked = await service.revokeSession(session.id);
    expect(revoked).toBe(true);
    expect(await service.validateSession(session.id)).toBeNull();
  });

  it("atomically consumes pairing codes once even under concurrent requests", async () => {
    const family = await service.registerFamily(uniqueEmail("pg-pair"), "Pass123456!", "Pair");
    createdFamilyIds.push(family.id);

    const pairing = await service.createPairingCode(family.id, "Desktop Win", "windows");
    expect(pairing.code).toMatch(/^SHMR-[A-Z0-9]{4}$/);

    const results = await Promise.allSettled([
      service.pairDevice(pairing.code),
      service.pairDevice(pairing.code),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it("enforces Guardian PIN on policy update, re-pairing, request resolution, and deletion", async () => {
    const family = await service.registerFamily(uniqueEmail("pg-pin"), "Pass123456!", "PinGuard");
    createdFamilyIds.push(family.id);

    const pairing = await service.createPairingCode(family.id, "Kid iPhone", "ios");
    const paired = await service.pairDevice(pairing.code);

    // Lock device with Guardian PIN + extended policy fields
    const locked = await service.updateDevicePolicy(family.id, paired.device.id, {
      lockMode: "guardian_pin",
      newGuardianPin: "654321",
      enabledCategories: ["adult", "gambling", "social"],
      customBlocklist: ["tiktok.com", "reddit.com"],
      customAllowlist: ["waze.com"],
    });
    expect(locked.policy.lockMode).toBe("guardian_pin");
    expect(locked.policy.hasGuardianPin).toBe(true);
    expect(locked.policy.enabledCategories).toEqual(["adult", "gambling", "social"]);
    expect(locked.policy.customBlocklist).toEqual(["tiktok.com", "reddit.com"]);
    expect(locked.policy.customAllowlist).toEqual(["waze.com"]);
    expect(locked.policyVersion).toBe(2);

    // Policy update without PIN fails
    await expect(
      service.updateDevicePolicy(family.id, paired.device.id, { level: "basic" })
    ).rejects.toMatchObject({ code: "GUARDIAN_PIN_REQUIRED", status: 403 });

    // Re-pair without PIN fails; with valid PIN succeeds
    await expect(
      service.createPairingCodeForDevice(family.id, paired.device.id)
    ).rejects.toMatchObject({ code: "GUARDIAN_PIN_REQUIRED", status: 403 });

    const rePair = await service.createPairingCodeForDevice(
      family.id,
      paired.device.id,
      "654321"
    );
    const rePaired = await service.pairDevice(rePair.code);
    expect(rePaired.device.id).toBe(paired.device.id);

    // Submit unlock request with new token, approve with PIN -> bumps policyVersion & allowRemoteUninstall
    const req = await service.submitUnlockRequest(rePaired.deviceToken, "Need banking app");
    await expect(
      service.resolveUnlockRequest(family.id, req.id, "approved")
    ).rejects.toMatchObject({ code: "GUARDIAN_PIN_REQUIRED", status: 403 });

    const resolved = await service.resolveUnlockRequest(family.id, req.id, "approved", "654321");
    expect(resolved.status).toBe("approved");

    const synced = await service.getPolicyByDeviceToken(rePaired.deviceToken);
    expect(synced?.policyVersion).toBe(3);
    expect(synced?.policy.allowRemoteUninstall).toBe(true);
    expect(synced?.latestRequest?.id).toBe(req.id);
    expect(synced?.latestRequest?.status).toBe("approved");

    // Delete without PIN fails; with valid PIN succeeds and cascades guardian_requests
    await expect(service.deleteDevice(family.id, paired.device.id)).rejects.toMatchObject({
      code: "GUARDIAN_PIN_REQUIRED",
      status: 403,
    });

    const deleted = await service.deleteDevice(family.id, paired.device.id, "654321");
    expect(deleted).toBe(true);

    // Verify ON DELETE CASCADE removed guardian_requests for that device
    const remainingReqs = await pool.query(
      `SELECT id FROM guardian_requests WHERE device_id = $1`,
      [paired.device.id]
    );
    expect(remainingReqs.rows).toHaveLength(0);
  });

  it("enforces time_delay cooldown in Postgres and allows loosening once expired", async () => {
    const family = await service.registerFamily(uniqueEmail("pg-delay"), "Pass123456!", "Delay");
    createdFamilyIds.push(family.id);

    const pairing = await service.createPairingCode(family.id, "Laptop", "macos");
    const paired = await service.pairDevice(pairing.code);

    await service.updateDevicePolicy(family.id, paired.device.id, {
      lockMode: "time_delay",
      delayHours: 12,
    });

    // First loosening attempt starts cooldown and throws 403 with unlockAvailableAt
    let firstUnlockAt: string | undefined;
    try {
      await service.updateDevicePolicy(family.id, paired.device.id, { lockMode: "unlocked" });
      expect.unreachable("Expected TIME_DELAY_COOLDOWN");
    } catch (err) {
      expect(err).toBeInstanceOf(ServiceError);
      const se = err as ServiceError;
      expect(se.code).toBe("TIME_DELAY_COOLDOWN");
      expect(se.status).toBe(403);
      firstUnlockAt = se.details?.unlockAvailableAt as string | undefined;
      expect(firstUnlockAt).toBeTruthy();
    }

    // Second attempt before expiry keeps the same cooldown timestamp
    await expect(
      service.updateDevicePolicy(family.id, paired.device.id, { lockMode: "unlocked" })
    ).rejects.toMatchObject({
      code: "TIME_DELAY_COOLDOWN",
      status: 403,
      details: { unlockAvailableAt: firstUnlockAt },
    });

    // Switching from time_delay -> guardian_pin, deleting, re-pairing, or approving must all be blocked during cooldown
    await expect(
      service.updateDevicePolicy(family.id, paired.device.id, {
        lockMode: "guardian_pin",
        newGuardianPin: "998877",
      })
    ).rejects.toMatchObject({
      code: "TIME_DELAY_COOLDOWN",
      status: 403,
      details: { unlockAvailableAt: firstUnlockAt },
    });
    await expect(service.deleteDevice(family.id, paired.device.id)).rejects.toMatchObject({
      code: "TIME_DELAY_COOLDOWN",
      status: 403,
      details: { unlockAvailableAt: firstUnlockAt },
    });
    await expect(
      service.createPairingCodeForDevice(family.id, paired.device.id)
    ).rejects.toMatchObject({
      code: "TIME_DELAY_COOLDOWN",
      status: 403,
      details: { unlockAvailableAt: firstUnlockAt },
    });
    const req = await service.submitUnlockRequest(paired.deviceToken, "Early unlock");
    await expect(
      service.resolveUnlockRequest(family.id, req.id, "approved")
    ).rejects.toMatchObject({
      code: "TIME_DELAY_COOLDOWN",
      status: 403,
      details: { unlockAvailableAt: firstUnlockAt },
    });
    // Denying succeeds immediately, and resolving a second time returns 409 REQUEST_ALREADY_RESOLVED
    const denied = await service.resolveUnlockRequest(family.id, req.id, "denied");
    expect(denied.status).toBe("denied");
    await expect(
      service.resolveUnlockRequest(family.id, req.id, "approved")
    ).rejects.toMatchObject({
      code: "REQUEST_ALREADY_RESOLVED",
      status: 409,
    });

    // Simulate cooldown expiry in Postgres
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    await pool.query(
      `UPDATE devices
       SET unlock_available_at = $1,
           policy = jsonb_set(policy, '{unlockAvailableAt}', to_jsonb($2::text))
       WHERE id = $3`,
      [new Date(pastIso), pastIso, paired.device.id]
    );

    // Now loosening succeeds and clears unlockAvailableAt
    const unlocked = await service.updateDevicePolicy(family.id, paired.device.id, {
      lockMode: "unlocked",
    });
    expect(unlocked.policy.lockMode).toBe("unlocked");
    expect(unlocked.policy.unlockAvailableAt).toBeNull();
  });

  it("supports personal and family account types in Postgres and switches via updateAccountType", async () => {
    const personalEmail = uniqueEmail("pg-personal");
    const personal = await service.registerFamily(
      personalEmail,
      "StrongPass2026!",
      "Solo User",
      "personal"
    );
    createdFamilyIds.push(personal.id);
    expect(personal.accountType).toBe("personal");

    const familyEmail = uniqueEmail("pg-family");
    const family = await service.registerFamily(
      familyEmail,
      "StrongPass2026!",
      "Family Account",
      "family"
    );
    createdFamilyIds.push(family.id);
    expect(family.accountType).toBe("family");

    // Persists across reads and login
    expect((await service.getFamilyById(personal.id))?.accountType).toBe("personal");
    expect((await service.loginFamily(personalEmail, "StrongPass2026!"))?.accountType).toBe(
      "personal"
    );
    expect((await service.getFamilyById(family.id))?.accountType).toBe("family");

    // Switch personal -> family -> personal
    const switchedToFamily = await service.updateAccountType(personal.id, "family");
    expect(switchedToFamily.accountType).toBe("family");
    expect((await service.getFamilyById(personal.id))?.accountType).toBe("family");

    const switchedBackToPersonal = await service.updateAccountType(personal.id, "personal");
    expect(switchedBackToPersonal.accountType).toBe("personal");
    expect((await service.getFamilyById(personal.id))?.accountType).toBe("personal");
  });

  it("enforces in-memory rate limits cleanly", () => {
    resetRateLimits();
    const key = `test-rl-${crypto.randomBytes(4).toString("hex")}`;
    expect(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed).toBe(true);
    expect(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed).toBe(true);
    const blocked = checkRateLimit(key, { limit: 2, windowMs: 10_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    resetRateLimits();
  });
});
