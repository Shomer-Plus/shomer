import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createFileStorage,
  createHouseholdService,
  type HouseholdService,
} from "@/lib/server/household-service";
import { errorToResponse } from "@/lib/server/http-utils";
import { assertTimeDelayElapsed, defaultPolicy } from "@/lib/server/policy-utils";

describe("household-service seam (isolated temp storage)", () => {
  let tempDir: string;
  let service: HouseholdService;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "shomer-test-"));
    const storage = createFileStorage(path.join(tempDir, "shomer-db.json"));
    service = createHouseholdService(storage);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("registers a family account, rejects duplicate emails, and authenticates credentials", async () => {
    const family = await service.registerFamily("parent@family.il", "StrongPass123!", "משפחת כהן");
    expect(family.email).toBe("parent@family.il");
    expect(family.name).toBe("משפחת כהן");

    await expect(
      service.registerFamily("parent@family.il", "OtherPass123!", "Duplicate")
    ).rejects.toThrow(/already exists/i);

    const loggedIn = await service.loginFamily("parent@family.il", "StrongPass123!");
    expect(loggedIn?.id).toBe(family.id);

    const badLogin = await service.loginFamily("parent@family.il", "WrongPassword");
    expect(badLogin).toBeNull();
  });

  it("pairs a device via SHMR-XXXX code and syncs policy rules with zero browsing history", async () => {
    const family = await service.registerFamily("home@shomer.org", "Pass12345!", "Home");
    const pairing = await service.createPairingCode(family.id, "אייפון של אבא", "ios");
    expect(pairing.code).toMatch(/^SHMR-[A-Z0-9]{4}$/);

    const paired = await service.pairDevice(pairing.code);
    expect(paired.device.name).toBe("אייפון של אבא");
    expect(paired.device.platform).toBe("ios");
    expect(paired.deviceToken.length).toBeGreaterThan(20);

    const synced = await service.getPolicyByDeviceToken(paired.deviceToken);
    expect(synced).not.toBeNull();
    expect(synced?.policyVersion).toBe(1);
    expect(synced?.policy.level).toBe("kosher");
    expect(synced?.policy.enforceSafeSearch).toBe(true);
    expect("browsingHistory" in (synced as object)).toBe(false);

    // Code is single-use
    await expect(service.pairDevice(pairing.code)).rejects.toThrow(/invalid|expired/i);
  });

  it("enforces Guardian PIN before allowing policy changes once locked", async () => {
    const family = await service.registerFamily("guard@shomer.org", "Pass12345!", "Guard");
    const pairing = await service.createPairingCode(family.id, "מחשב סלון", "windows");
    const paired = await service.pairDevice(pairing.code);

    // Lock with Guardian PIN
    const locked = await service.updateDevicePolicy(family.id, paired.device.id, {
      lockMode: "guardian_pin",
      newGuardianPin: "482910",
    });
    expect(locked.policy.lockMode).toBe("guardian_pin");
    expect(locked.policyVersion).toBe(2);

    // Attempt to lower level without PIN -> denied
    await expect(
      service.updateDevicePolicy(family.id, paired.device.id, { level: "basic" })
    ).rejects.toThrow(/guardian pin/i);

    // Attempt with wrong PIN -> denied
    await expect(
      service.updateDevicePolicy(family.id, paired.device.id, { level: "basic" }, "000000")
    ).rejects.toThrow(/guardian pin/i);

    // Valid PIN -> succeeds and bumps version
    const updated = await service.updateDevicePolicy(
      family.id,
      paired.device.id,
      { level: "family", blockGoogleImages: false },
      "482910"
    );
    expect(updated.policy.level).toBe("family");
    expect(updated.policy.blockGoogleImages).toBe(false);
    expect(updated.policyVersion).toBe(3);
  });

  it("supports Guardian approval requests from a paired device", async () => {
    const family = await service.registerFamily("req@shomer.org", "Pass12345!", "Req");
    const pairing = await service.createPairingCode(family.id, "טלפון דניאל", "android");
    const paired = await service.pairDevice(pairing.code);

    const request = await service.submitUnlockRequest(
      paired.deviceToken,
      "אפשר לפתוח את Waze לדרך?"
    );
    expect(request.status).toBe("pending");

    const resolved = await service.resolveUnlockRequest(family.id, request.id, "approved");
    expect(resolved.status).toBe("approved");
    expect(resolved.resolvedAt).toBeTruthy();
  });

  it("rejects enabling Guardian PIN lock without a PIN and enforces PIN on request resolution", async () => {
    const family = await service.registerFamily("pinlock@shomer.org", "Pass12345!", "PinLock");
    const pairing = await service.createPairingCode(family.id, "אייפון מוגן", "ios");
    const paired = await service.pairDevice(pairing.code);

    await expect(
      service.updateDevicePolicy(family.id, paired.device.id, { lockMode: "guardian_pin" })
    ).rejects.toThrow(/guardian pin/i);

    await service.updateDevicePolicy(family.id, paired.device.id, {
      lockMode: "guardian_pin",
      newGuardianPin: "918273",
    });

    const req = await service.submitUnlockRequest(paired.deviceToken, "פתיחת Waze");

    await expect(
      service.resolveUnlockRequest(family.id, req.id, "approved")
    ).rejects.toThrow(/guardian pin/i);

    const approved = await service.resolveUnlockRequest(family.id, req.id, "approved", "918273");
    expect(approved.status).toBe("approved");
  });

  it("serializes concurrent storage mutations without losing records", async () => {
    const family = await service.registerFamily("race@shomer.org", "Pass12345!", "Race");
    const codes = await Promise.all([
      service.createPairingCode(family.id, "Device 1", "ios"),
      service.createPairingCode(family.id, "Device 2", "android"),
      service.createPairingCode(family.id, "Device 3", "windows"),
      service.createPairingCode(family.id, "Device 4", "macos"),
    ]);

    const paired = await Promise.all(codes.map((c) => service.pairDevice(c.code)));
    expect(paired).toHaveLength(4);
    const listed = await service.listDevices(family.id);
    expect(listed).toHaveLength(4);
  });

  it("enforces Guardian PIN on deleteDevice and createPairingCodeForDevice", async () => {
    const family = await service.registerFamily("pinops@shomer.org", "Pass12345!", "PinOps");
    const pairing = await service.createPairingCode(family.id, "Locked PC", "windows");
    const paired = await service.pairDevice(pairing.code);

    await service.updateDevicePolicy(family.id, paired.device.id, {
      lockMode: "guardian_pin",
      newGuardianPin: "778899",
    });

    await expect(
      service.createPairingCodeForDevice(family.id, paired.device.id)
    ).rejects.toThrow(/guardian pin/i);

    const rePair = await service.createPairingCodeForDevice(
      family.id,
      paired.device.id,
      "778899"
    );
    expect(rePair.targetDeviceId).toBe(paired.device.id);

    await expect(service.deleteDevice(family.id, paired.device.id)).rejects.toThrow(
      /guardian pin/i
    );

    const deleted = await service.deleteDevice(family.id, paired.device.id, "778899");
    expect(deleted).toBe(true);
  });

  it("enforces time_delay cooldown server-side and returns unlockAvailableAt", async () => {
    const family = await service.registerFamily("delay@shomer.org", "Pass12345!", "Delay");
    const pairing = await service.createPairingCode(family.id, "Delay Phone", "android");
    const paired = await service.pairDevice(pairing.code);

    await service.updateDevicePolicy(family.id, paired.device.id, {
      lockMode: "time_delay",
      delayHours: 24,
    });

    try {
      await service.updateDevicePolicy(family.id, paired.device.id, { lockMode: "unlocked" });
      expect.unreachable("Should have rejected with time_delay cooldown");
    } catch (err) {
      const se = err as { code?: string; status?: number; details?: { unlockAvailableAt?: string } };
      expect(se.code).toBe("TIME_DELAY_COOLDOWN");
      expect(se.status).toBe(403);
      expect(se.details?.unlockAvailableAt).toBeTruthy();
    }

    const updated = await service.getDevice(family.id, paired.device.id);
    expect(updated?.policy.unlockAvailableAt).toBeTruthy();
  });

  it("sets allowRemoteUninstall, bumps policyVersion, and surfaces latestRequest on approval", async () => {
    const family = await service.registerFamily("approve@shomer.org", "Pass12345!", "Approve");
    const pairing = await service.createPairingCode(family.id, "Work PC", "windows");
    const paired = await service.pairDevice(pairing.code);

    const req = await service.submitUnlockRequest(paired.deviceToken, "Need temporary access");
    await service.resolveUnlockRequest(family.id, req.id, "approved");

    const synced = await service.getPolicyByDeviceToken(paired.deviceToken);
    expect(synced?.policyVersion).toBe(2);
    expect(synced?.policy.allowRemoteUninstall).toBe(true);
    expect(synced?.latestRequest?.id).toBe(req.id);
    expect(synced?.latestRequest?.status).toBe("approved");
  });

  it("creates, validates, and revokes sessions", async () => {
    const family = await service.registerFamily("sess@shomer.org", "Pass12345!", "Sess");
    const sess = await service.createSession(family.id, 3600);
    expect((await service.validateSession(sess.id))?.familyId).toBe(family.id);

    expect(await service.revokeSession(sess.id)).toBe(true);
    expect(await service.validateSession(sess.id)).toBeNull();
  });

  it("supports personal and family account types, persists across reads, and switches via updateAccountType", async () => {
    const personal = await service.registerFamily(
      "solo@shomer.org",
      "StrongPass123!",
      "Eliyahu Personal",
      "personal"
    );
    expect(personal.accountType).toBe("personal");

    const family = await service.registerFamily(
      "household@shomer.org",
      "StrongPass123!",
      "Cohen Family",
      "family"
    );
    expect(family.accountType).toBe("family");

    // Default when omitted is "family"
    const defaultAcc = await service.registerFamily(
      "default@shomer.org",
      "StrongPass123!",
      "Default Household"
    );
    expect(defaultAcc.accountType).toBe("family");

    // Persists across reads and logins
    expect((await service.getFamilyById(personal.id))?.accountType).toBe("personal");
    expect((await service.loginFamily("solo@shomer.org", "StrongPass123!"))?.accountType).toBe(
      "personal"
    );
    expect((await service.getFamilyById(family.id))?.accountType).toBe("family");

    // Switch personal -> family -> personal
    const upgraded = await service.updateAccountType(personal.id, "family");
    expect(upgraded.accountType).toBe("family");
    expect((await service.getFamilyById(personal.id))?.accountType).toBe("family");

    const downgraded = await service.updateAccountType(personal.id, "personal");
    expect(downgraded.accountType).toBe("personal");
    expect((await service.getFamilyById(personal.id))?.accountType).toBe("personal");

    // Demo account seeds as "family"
    const demo = await service.seedDemoFamily();
    expect(demo.family.accountType).toBe("family");
  });

  it("blocks time_delay bypass via lockMode switch, delete, re-pair, and approve; rejects double-resolve", async () => {
    const family = await service.registerFamily("sec@shomer.org", "Pass12345!", "Sec");
    const pairing = await service.createPairingCode(family.id, "Locked Delay Phone", "ios");
    const paired = await service.pairDevice(pairing.code);

    await service.updateDevicePolicy(family.id, paired.device.id, {
      lockMode: "time_delay",
      delayHours: 24,
    });

    // Switching from time_delay -> guardian_pin must trigger cooldown (C1)
    await expect(
      service.updateDevicePolicy(family.id, paired.device.id, {
        lockMode: "guardian_pin",
        newGuardianPin: "123456",
      })
    ).rejects.toMatchObject({ code: "TIME_DELAY_COOLDOWN", status: 403 });

    // deleteDevice and createPairingCodeForDevice must enforce cooldown (C2)
    await expect(service.deleteDevice(family.id, paired.device.id)).rejects.toMatchObject({
      code: "TIME_DELAY_COOLDOWN",
      status: 403,
    });
    await expect(
      service.createPairingCodeForDevice(family.id, paired.device.id)
    ).rejects.toMatchObject({
      code: "TIME_DELAY_COOLDOWN",
      status: 403,
    });

    // Approving unlock request enforces cooldown, while denying succeeds and cannot be re-resolved
    const req = await service.submitUnlockRequest(paired.deviceToken, "Remove protection");
    await expect(
      service.resolveUnlockRequest(family.id, req.id, "approved")
    ).rejects.toMatchObject({ code: "TIME_DELAY_COOLDOWN", status: 403 });

    const denied = await service.resolveUnlockRequest(family.id, req.id, "denied");
    expect(denied.status).toBe("denied");

    await expect(
      service.resolveUnlockRequest(family.id, req.id, "approved")
    ).rejects.toMatchObject({ code: "REQUEST_ALREADY_RESOLVED", status: 409 });

    // assertTimeDelayElapsed helper
    const lockedPolicy = { ...defaultPolicy(), lockMode: "time_delay" as const, delayHours: 12 };
    expect(() => assertTimeDelayElapsed(lockedPolicy, null)).toThrow(/cooldown/i);
    expect(() =>
      assertTimeDelayElapsed(lockedPolicy, new Date(Date.now() - 1000).toISOString())
    ).not.toThrow();

    // errorToResponse must not leak internal error messages (L1)
    const res = errorToResponse(new Error("relation \"pg_secret\" does not exist"), "Generic failure", 500);
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.error).toBe("Generic failure");
    expect(body.error).not.toContain("pg_secret");
  });
});
