import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createFileStorage, createHouseholdService, type ServiceError } from "../lib/server/household-service";
import { defaultPolicy, isPolicyLoosening } from "../lib/server/policy-utils";

const tempDirs: string[] = [];

function makeTestService() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shomer-sync-patch-"));
  tempDirs.push(dir);
  return createHouseholdService(createFileStorage(path.join(dir, "db.json")));
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("2-Way Device Policy Sync (PATCH /api/sync/policy) & Schedule Loosening Guard", () => {
  it("allows an unlocked device to toggle blockedServices and SafeSearch via device token", async () => {
    const svc = makeTestService();
    const fam = await svc.registerFamily("parent@example.com", "StrongPass123", "Parent");
    const pair = await svc.createPairingCode(fam.id, "Pixel 9", "android");
    const { device, deviceToken } = await svc.pairDevice(pair.code);
    expect(device.policyVersion).toBe(1);

    const updated = await svc.updatePolicyByDeviceToken(deviceToken, {
      blockedServices: ["tiktok", "instagram", "youtube"],
      blockGoogleImages: false,
      enforceSafeSearch: true,
    });
    expect(updated.policyVersion).toBe(2);
    expect(updated.policy.blockedServices).toEqual(["tiktok", "instagram", "youtube"]);
    expect(updated.policy.blockGoogleImages).toBe(false);
  });

  it("rejects forbidden lock/security fields with 403 FORBIDDEN_DEVICE_FIELD", async () => {
    const svc = makeTestService();
    const fam = await svc.registerFamily("guard@example.com", "StrongPass123", "Guard");
    const pair = await svc.createPairingCode(fam.id, "Galaxy S26", "android");
    const { deviceToken } = await svc.pairDevice(pair.code);

    for (const forbiddenPatch of [
      { lockMode: "unlocked" },
      { delayHours: 1 },
      { newGuardianPin: "9999" },
      { allowRemoteUninstall: true },
      { hideAppStore: false },
      { schedules: [] },
    ]) {
      await expect(
        svc.updatePolicyByDeviceToken(deviceToken, forbiddenPatch)
      ).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN_DEVICE_FIELD",
      } satisfies Partial<ServiceError>);
    }
  });

  it("rejects all device-initiated updates with 403 DEVICE_LOCKED when guardian_pin or time_delay is active", async () => {
    const svc = makeTestService();
    const fam = await svc.registerFamily("locked@example.com", "StrongPass123", "Locked");
    const pair = await svc.createPairingCode(fam.id, "Child Phone", "android");
    const { device, deviceToken } = await svc.pairDevice(pair.code);

    await svc.updateDevicePolicy(fam.id, device.id, {
      lockMode: "guardian_pin",
      newGuardianPin: "482910",
    });

    await expect(
      svc.updatePolicyByDeviceToken(deviceToken, {
        blockedServices: [],
      })
    ).rejects.toMatchObject({
      status: 403,
      code: "DEVICE_LOCKED",
    });

    await svc.updateDevicePolicy(
      fam.id,
      device.id,
      { lockMode: "time_delay", delayHours: 24 },
      "482910"
    );

    await expect(
      svc.updatePolicyByDeviceToken(deviceToken, {
        blockGoogleImages: false,
      })
    ).rejects.toMatchObject({
      status: 403,
      code: "DEVICE_LOCKED",
    });
  });

  it("detects schedule mode weakening, day removal, window narrowing, and blockedServices removal in isPolicyLoosening", () => {
    const base = {
      ...defaultPolicy(),
      blockedServices: ["tiktok", "instagram"],
      schedules: [
        {
          id: "shabbat",
          labelHe: "שבת",
          labelEn: "Shabbat",
          enabled: true,
          days: [5, 6],
          startTime: "17:30",
          endTime: "21:00",
          mode: "full_lock" as const,
        },
      ],
    };

    // Removing a blocked service is loosening
    expect(isPolicyLoosening(base, { blockedServices: ["tiktok"] })).toBe(true);
    // Adding a blocked service is tightening (not loosening)
    expect(isPolicyLoosening(base, { blockedServices: ["tiktok", "instagram", "youtube"] })).toBe(
      false
    );

    // Weakening schedule mode (full_lock -> block_social) is loosening
    expect(
      isPolicyLoosening(base, {
        schedules: [{ ...base.schedules[0], mode: "block_social" }],
      })
    ).toBe(true);

    // Removing a day from schedule is loosening
    expect(
      isPolicyLoosening(base, {
        schedules: [{ ...base.schedules[0], days: [6] }],
      })
    ).toBe(true);

    // Narrowing schedule window (17:30-21:00 = 210m -> 19:00-20:00 = 60m) is loosening
    expect(
      isPolicyLoosening(base, {
        schedules: [{ ...base.schedules[0], startTime: "19:00", endTime: "20:00" }],
      })
    ).toBe(true);

    // Widening schedule window (17:00-21:30 = 270m) is NOT loosening
    expect(
      isPolicyLoosening(base, {
        schedules: [{ ...base.schedules[0], startTime: "17:00", endTime: "21:30" }],
      })
    ).toBe(false);
  });
});
