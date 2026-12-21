import crypto from "node:crypto";
import path from "node:path";
import { checkPostgresHealth, getDbPool } from "./db";
import { createFileStorage } from "./file-storage";
import {
  ServiceError,
  VALID_ACCOUNT_TYPES,
  VALID_PLATFORMS,
  type AccountType,
  type DevicePlatform,
  type FamilyAccountRecord,
  type FamilyDevice,
  type GuardianRequest,
  type LatestRequestSummary,
  type PairingCodeRecord,
  type PolicyPatch,
  type PublicDevice,
  type PublicFamily,
  type SessionRecord,
  type StorageAdapter,
} from "./household-types";
import {
  assertGuardianPinIfLocked,
  checkTimeDelayCooldown,
  defaultPolicy,
  evaluateDeviceSelfPolicyPatch,
  evaluatePolicyUpdate,
  hashSecret,
  randomPairingCode,
  sha256,
  toPublicDevice,
  toPublicFamily,
  verifySecret,
} from "./policy-utils";
import { createPostgresHouseholdService } from "./postgres-household-service";

export { createFileStorage } from "./file-storage";
export { createPostgresHouseholdService } from "./postgres-household-service";
export { ServiceError, VALID_ACCOUNT_TYPES } from "./household-types";
export type {
  AccountType,
  DevicePlatform,
  GuardianRequest,
  LatestRequestSummary,
  LockMode,
  PairingCodeRecord,
  PolicyLevel,
  PolicyPatch,
  PublicDevice,
  PublicFamily,
  SessionRecord,
  StorageAdapter,
} from "./household-types";

export interface HouseholdService {
  registerFamily(
    email: string,
    password: string,
    name: string,
    accountType?: AccountType
  ): Promise<PublicFamily>;
  loginFamily(email: string, password: string): Promise<PublicFamily | null>;
  getFamilyById(familyId: string): Promise<PublicFamily | null>;
  updateAccountType(familyId: string, accountType: AccountType): Promise<PublicFamily>;
  createSession(familyId: string, ttlSeconds?: number): Promise<SessionRecord>;
  validateSession(sessionId: string): Promise<SessionRecord | null>;
  revokeSession(sessionId: string): Promise<boolean>;
  listDevices(familyId: string): Promise<PublicDevice[]>;
  getDevice(familyId: string, deviceId: string): Promise<PublicDevice | null>;
  verifyDevicePin(familyId: string, deviceId: string, pin: string): Promise<boolean>;
  verifyDevicePinByToken(
    deviceToken: string,
    pin: string
  ): Promise<{ deviceId: string; valid: boolean } | null>;
  deleteDevice(familyId: string, deviceId: string, guardianPin?: string): Promise<boolean>;
  createPairingCode(
    familyId: string,
    deviceName: string,
    platform: DevicePlatform
  ): Promise<PairingCodeRecord>;
  createPairingCodeForDevice(
    familyId: string,
    deviceId: string,
    guardianPin?: string
  ): Promise<PairingCodeRecord>;
  pairDevice(code: string): Promise<{ device: PublicDevice; deviceToken: string }>;
  getPolicyByDeviceToken(
    deviceToken: string
  ): Promise<{
    deviceId: string;
    policyVersion: number;
    policy: PublicDevice["policy"];
    latestRequest: LatestRequestSummary | null;
  } | null>;
  getPolicyByDeviceId(
    deviceId: string
  ): Promise<{
    deviceId: string;
    policyVersion: number;
    policy: PublicDevice["policy"];
  } | null>;
  updatePolicyByDeviceToken(
    deviceToken: string,
    patch: Record<string, unknown>
  ): Promise<{
    deviceId: string;
    policyVersion: number;
    policy: PublicDevice["policy"];
    latestRequest: LatestRequestSummary | null;
  }>;
  updateDevicePolicy(
    familyId: string,
    deviceId: string,
    patch: PolicyPatch,
    guardianPin?: string
  ): Promise<PublicDevice>;
  listRequests(familyId: string): Promise<GuardianRequest[]>;
  submitUnlockRequest(deviceToken: string, reason: string): Promise<GuardianRequest>;
  resolveUnlockRequest(
    familyId: string,
    requestId: string,
    decision: "approved" | "denied",
    guardianPin?: string
  ): Promise<GuardianRequest>;
  seedDemoFamily(): Promise<{ family: PublicFamily; devices: PublicDevice[] }>;
}

export function createHouseholdService(storage: StorageAdapter): HouseholdService {
  return {
    async registerFamily(email, password, name, accountType = "family") {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail.includes("@") || password.length < 6) {
        throw new ServiceError(
          "Invalid email or password (minimum 6 characters).",
          "INVALID_CREDENTIALS",
          400
        );
      }
      if (!VALID_ACCOUNT_TYPES.includes(accountType)) {
        throw new ServiceError(
          "Invalid account type. Must be 'personal' or 'family'.",
          "INVALID_ACCOUNT_TYPE",
          400
        );
      }
      return storage.update((db) => {
        if (db.families.some((f) => f.email === normalizedEmail)) {
          throw new ServiceError(
            "An account with this email already exists.",
            "EMAIL_EXISTS",
            409
          );
        }
        const record: FamilyAccountRecord = {
          id: `fam_${crypto.randomBytes(6).toString("hex")}`,
          email: normalizedEmail,
          name: name.trim() || "Shomer Family",
          accountType,
          passwordHash: hashSecret(password),
          createdAt: new Date().toISOString(),
        };
        db.families.push(record);
        return toPublicFamily(record);
      });
    },

    async loginFamily(email, password) {
      const normalizedEmail = email.trim().toLowerCase();
      const db = await storage.read();
      const found = db.families.find((f) => f.email === normalizedEmail);
      if (!found || !verifySecret(password, found.passwordHash)) {
        return null;
      }
      return toPublicFamily(found);
    },

    async getFamilyById(familyId) {
      const db = await storage.read();
      const found = db.families.find((f) => f.id === familyId);
      return found ? toPublicFamily(found) : null;
    },

    async updateAccountType(familyId, accountType) {
      if (!VALID_ACCOUNT_TYPES.includes(accountType)) {
        throw new ServiceError(
          "Invalid account type. Must be 'personal' or 'family'.",
          "INVALID_ACCOUNT_TYPE",
          400
        );
      }
      return storage.update((db) => {
        const found = db.families.find((f) => f.id === familyId);
        if (!found) {
          throw new ServiceError("Account not found.", "FAMILY_NOT_FOUND", 404);
        }
        found.accountType = accountType;
        return toPublicFamily(found);
      });
    },

    async createSession(familyId, ttlSeconds = 60 * 60 * 24 * 14) {
      return storage.update((db) => {
        const now = Date.now();
        const sessions = (db.sessions ?? []).filter((s) => Date.parse(s.expiresAt) > now);
        const record: SessionRecord = {
          id: `sess_${crypto.randomBytes(16).toString("hex")}`,
          familyId,
          createdAt: new Date(now).toISOString(),
          expiresAt: new Date(now + ttlSeconds * 1000).toISOString(),
        };
        sessions.push(record);
        db.sessions = sessions;
        return record;
      });
    },

    async validateSession(sessionId) {
      const db = await storage.read();
      const now = Date.now();
      const found = (db.sessions ?? []).find(
        (s) => s.id === sessionId && Date.parse(s.expiresAt) > now
      );
      return found ?? null;
    },

    async revokeSession(sessionId) {
      return storage.update((db) => {
        const list = db.sessions ?? [];
        const before = list.length;
        db.sessions = list.filter((s) => s.id !== sessionId);
        return db.sessions.length < before;
      });
    },

    async listDevices(familyId) {
      const db = await storage.read();
      return db.devices.filter((d) => d.familyId === familyId).map(toPublicDevice);
    },

    async getDevice(familyId, deviceId) {
      const db = await storage.read();
      const found = db.devices.find((d) => d.familyId === familyId && d.id === deviceId);
      return found ? toPublicDevice(found) : null;
    },

    async verifyDevicePin(familyId, deviceId, pin) {
      const db = await storage.read();
      const found = db.devices.find((d) => d.familyId === familyId && d.id === deviceId);
      if (!found) return false;
      if (!found.policy.guardianPinHash) return true;
      return verifySecret(pin, found.policy.guardianPinHash);
    },

    async verifyDevicePinByToken(deviceToken, pin) {
      const db = await storage.read();
      const tokenHash = sha256(deviceToken);
      const found = db.devices.find((d) => d.deviceTokenHash === tokenHash);
      if (!found) return null;
      const hash = found.policy.guardianPinHash;
      if (!hash) return { deviceId: found.id, valid: true };
      return { deviceId: found.id, valid: verifySecret(pin, hash) };
    },

    async deleteDevice(familyId, deviceId, guardianPin) {
      let cooldownError: ServiceError | null = null;
      const deleted = await storage.update((db) => {
        const device = db.devices.find((d) => d.familyId === familyId && d.id === deviceId);
        if (!device) return false;
        assertGuardianPinIfLocked(device.policy, guardianPin, "delete this locked device");
        const cooldown = checkTimeDelayCooldown(device.policy, device.policy.unlockAvailableAt);
        if (cooldown) {
          if (cooldown.startedNow) {
            device.policy = {
              ...device.policy,
              unlockAvailableAt: cooldown.unlockAvailableAt,
            };
          }
          cooldownError = cooldown.error;
          return false;
        }
        db.devices = db.devices.filter((d) => !(d.familyId === familyId && d.id === deviceId));
        db.pairingCodes = db.pairingCodes.filter((c) => c.targetDeviceId !== deviceId);
        db.requests = db.requests.filter((r) => r.deviceId !== deviceId);
        return true;
      });
      if (cooldownError) {
        throw cooldownError;
      }
      return deleted;
    },

    async createPairingCode(familyId, deviceName, platform) {
      if (!VALID_PLATFORMS.has(platform)) {
        throw new ServiceError("Unsupported device platform.", "INVALID_PLATFORM", 400);
      }
      return storage.update((db) => {
        const now = Date.now();
        db.pairingCodes = db.pairingCodes.filter((c) => Date.parse(c.expiresAt) > now);
        const record: PairingCodeRecord = {
          code: randomPairingCode(),
          familyId,
          deviceName: deviceName.trim() || `${platform.toUpperCase()} Device`,
          platform,
          expiresAt: new Date(now + 15 * 60 * 1000).toISOString(),
        };
        db.pairingCodes.push(record);
        return record;
      });
    },

    async createPairingCodeForDevice(familyId, deviceId, guardianPin) {
      let cooldownError: ServiceError | null = null;
      const record = await storage.update((db) => {
        const dev = db.devices.find((d) => d.familyId === familyId && d.id === deviceId);
        if (!dev) {
          throw new ServiceError("Device not found.", "DEVICE_NOT_FOUND", 404);
        }
        assertGuardianPinIfLocked(
          dev.policy,
          guardianPin,
          "generate a pairing code for this locked device"
        );
        const cooldown = checkTimeDelayCooldown(dev.policy, dev.policy.unlockAvailableAt);
        if (cooldown) {
          if (cooldown.startedNow) {
            dev.policy = {
              ...dev.policy,
              unlockAvailableAt: cooldown.unlockAvailableAt,
            };
          }
          cooldownError = cooldown.error;
          return null;
        }
        if (dev.policy.lockMode === "time_delay" && dev.policy.unlockAvailableAt) {
          dev.policy = {
            ...dev.policy,
            unlockAvailableAt: null,
          };
        }
        const now = Date.now();
        db.pairingCodes = db.pairingCodes.filter((c) => Date.parse(c.expiresAt) > now);
        const nextRecord: PairingCodeRecord = {
          code: randomPairingCode(),
          familyId,
          deviceName: dev.name,
          platform: dev.platform,
          targetDeviceId: dev.id,
          expiresAt: new Date(now + 15 * 60 * 1000).toISOString(),
        };
        db.pairingCodes.push(nextRecord);
        return nextRecord;
      });
      if (cooldownError) {
        throw cooldownError;
      }
      return record!;
    },

    async pairDevice(code) {
      const normalized = code.trim().toUpperCase();
      return storage.update((db) => {
        const idx = db.pairingCodes.findIndex(
          (c) => c.code === normalized && Date.parse(c.expiresAt) > Date.now()
        );
        if (idx === -1) {
          throw new ServiceError(
            "Invalid or expired pairing code.",
            "INVALID_PAIRING_CODE",
            400
          );
        }
        const [record] = db.pairingCodes.splice(idx, 1);
        const deviceToken = `shmr_tok_${crypto.randomBytes(20).toString("hex")}`;
        if (record.targetDeviceId) {
          const existing = db.devices.find(
            (d) => d.familyId === record.familyId && d.id === record.targetDeviceId
          );
          if (existing) {
            existing.deviceTokenHash = sha256(deviceToken);
            existing.lastSyncedAt = new Date().toISOString();
            return { device: toPublicDevice(existing), deviceToken };
          }
        }
        const device: FamilyDevice = {
          id: `dev_${crypto.randomBytes(6).toString("hex")}`,
          familyId: record.familyId,
          name: record.deviceName,
          platform: record.platform,
          deviceTokenHash: sha256(deviceToken),
          policyVersion: 1,
          policy: defaultPolicy(),
          createdAt: new Date().toISOString(),
          lastSyncedAt: new Date().toISOString(),
        };
        db.devices.push(device);
        return { device: toPublicDevice(device), deviceToken };
      });
    },

    async getPolicyByDeviceToken(deviceToken) {
      const tokenHash = sha256(deviceToken);
      return storage.update((db) => {
        const device = db.devices.find((d) => d.deviceTokenHash === tokenHash);
        if (!device) return null;
        device.lastSyncedAt = new Date().toISOString();
        const pub = toPublicDevice(device);
        const deviceRequests = db.requests
          .filter((r) => r.deviceId === device.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const latest = deviceRequests[0];
        return {
          deviceId: pub.id,
          policyVersion: pub.policyVersion,
          policy: pub.policy,
          latestRequest: latest
            ? {
                id: latest.id,
                status: latest.status,
                reason: latest.reason,
                createdAt: latest.createdAt,
                resolvedAt: latest.resolvedAt,
              }
            : null,
        };
      });
    },

    async getPolicyByDeviceId(deviceId) {
      const db = await storage.read();
      const device = db.devices.find((d) => d.id === deviceId);
      if (!device) return null;
      const pub = toPublicDevice(device);
      return {
        deviceId: pub.id,
        policyVersion: pub.policyVersion,
        policy: pub.policy,
      };
    },

    async updatePolicyByDeviceToken(deviceToken, rawPatch) {
      const tokenHash = sha256(deviceToken);
      return storage.update((db) => {
        const device = db.devices.find((d) => d.deviceTokenHash === tokenHash);
        if (!device) {
          throw new ServiceError("Unknown device token.", "UNKNOWN_DEVICE_TOKEN", 404);
        }
        device.policy = evaluateDeviceSelfPolicyPatch(device.policy, rawPatch);
        device.policyVersion += 1;
        device.lastSyncedAt = new Date().toISOString();
        const pub = toPublicDevice(device);
        const deviceRequests = db.requests
          .filter((r) => r.deviceId === device.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const latest = deviceRequests[0];
        return {
          deviceId: pub.id,
          policyVersion: pub.policyVersion,
          policy: pub.policy,
          latestRequest: latest
            ? {
                id: latest.id,
                status: latest.status,
                reason: latest.reason,
                createdAt: latest.createdAt,
                resolvedAt: latest.resolvedAt,
              }
            : null,
        };
      });
    },

    async updateDevicePolicy(familyId, deviceId, patch, guardianPin) {
      let cooldownError: ServiceError | null = null;
      const updated = await storage.update((db) => {
        const device = db.devices.find((d) => d.familyId === familyId && d.id === deviceId);
        if (!device) {
          throw new ServiceError("Device not found.", "DEVICE_NOT_FOUND", 404);
        }

        const outcome = evaluatePolicyUpdate(device.policy, patch, guardianPin);
        if (outcome.kind === "cooldown") {
          if (outcome.startedNow) {
            device.policy = {
              ...device.policy,
              unlockAvailableAt: outcome.unlockAvailableAt,
            };
          }
          cooldownError = outcome.error;
          return null;
        }

        device.policy = outcome.nextPolicy;
        device.policyVersion += 1;
        return toPublicDevice(device);
      });

      if (cooldownError) {
        throw cooldownError;
      }
      return updated!;
    },

    async listRequests(familyId) {
      const db = await storage.read();
      return db.requests
        .filter((r) => r.familyId === familyId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async submitUnlockRequest(deviceToken, reason) {
      const tokenHash = sha256(deviceToken);
      return storage.update((db) => {
        const device = db.devices.find((d) => d.deviceTokenHash === tokenHash);
        if (!device) {
          throw new ServiceError("Invalid device token.", "INVALID_DEVICE_TOKEN", 401);
        }
        const req: GuardianRequest = {
          id: `req_${crypto.randomBytes(6).toString("hex")}`,
          familyId: device.familyId,
          deviceId: device.id,
          deviceName: device.name,
          reason: reason.trim() || "Policy change request",
          status: "pending",
          createdAt: new Date().toISOString(),
          resolvedAt: null,
        };
        db.requests.push(req);
        return req;
      });
    },

    async resolveUnlockRequest(familyId, requestId, decision, guardianPin) {
      let cooldownError: ServiceError | null = null;
      const resolved = await storage.update((db) => {
        const req = db.requests.find((r) => r.familyId === familyId && r.id === requestId);
        if (!req) {
          throw new ServiceError("Request not found.", "REQUEST_NOT_FOUND", 404);
        }
        if (req.status !== "pending") {
          throw new ServiceError(
            "This unlock request has already been resolved.",
            "REQUEST_ALREADY_RESOLVED",
            409
          );
        }
        const device = db.devices.find((d) => d.id === req.deviceId && d.familyId === familyId);
        if (device) {
          assertGuardianPinIfLocked(
            device.policy,
            guardianPin,
            "resolve requests on a locked device"
          );
          if (decision === "approved") {
            const cooldown = checkTimeDelayCooldown(device.policy, device.policy.unlockAvailableAt);
            if (cooldown) {
              if (cooldown.startedNow) {
                device.policy = {
                  ...device.policy,
                  unlockAvailableAt: cooldown.unlockAvailableAt,
                };
              }
              cooldownError = cooldown.error;
              return null;
            }
            device.policy = {
              ...device.policy,
              allowRemoteUninstall: true,
              ...(device.policy.lockMode === "time_delay" ? { unlockAvailableAt: null } : {}),
            };
            device.policyVersion += 1;
          }
        }
        req.status = decision;
        req.resolvedAt = new Date().toISOString();
        return req;
      });
      if (cooldownError) {
        throw cooldownError;
      }
      return resolved!;
    },

    async seedDemoFamily() {
      const demoEmail = "demo@shomer.app";
      const db = await storage.read();
      let existing = db.families.find((f) => f.email === demoEmail);
      if (!existing) {
        const created = await this.registerFamily(
          demoEmail,
          "ShomerDemo2026!",
          "משפחת שומר",
          "family"
        );
        const freshDb = await storage.read();
        existing = freshDb.families.find((f) => f.id === created.id)!;

        const p1 = await this.createPairingCode(existing.id, "iPhone 16 Pro — עסקי", "ios");
        const d1 = await this.pairDevice(p1.code);
        await this.updateDevicePolicy(existing.id, d1.device.id, {
          level: "kosher",
          lockMode: "guardian_pin",
          newGuardianPin: "482910",
        });

        const p2 = await this.createPairingCode(existing.id, "Galaxy S26 — טלפון דניאל", "android");
        const d2 = await this.pairDevice(p2.code);
        await this.submitUnlockRequest(d2.deviceToken, "אפשר לפתוח את Pango לחניה?");

        const p3 = await this.createPairingCode(existing.id, "מחשב ביתי (Windows)", "windows");
        await this.pairDevice(p3.code);
      }

      const devices = await this.listDevices(existing.id);
      return { family: toPublicFamily(existing), devices };
    },
  };
}

let cachedKey: string | null = null;
let cachedService: HouseholdService | null = null;

export function getHouseholdService(): HouseholdService {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const key = `pg:${databaseUrl}`;
    if (!cachedService || cachedKey !== key) {
      cachedService = createPostgresHouseholdService(getDbPool(databaseUrl));
      cachedKey = key;
    }
    return cachedService;
  }

  const dbPath =
    process.env.SHOMER_DB_PATH ?? path.join(process.cwd(), "data", "shomer-db.json");
  const key = `file:${dbPath}`;
  if (!cachedService || cachedKey !== key) {
    cachedService = createHouseholdService(createFileStorage(dbPath));
    cachedKey = key;
  }
  return cachedService;
}

export async function checkStorageHealth(): Promise<{
  database: "postgres" | "file";
  connected: boolean;
  latencyMs?: number;
  error?: string;
}> {
  const usesPostgres = Boolean(process.env.DATABASE_URL?.trim());
  if (!usesPostgres) {
    return { database: "file", connected: true };
  }
  const health = await checkPostgresHealth();
  return { database: "postgres", ...health };
}
