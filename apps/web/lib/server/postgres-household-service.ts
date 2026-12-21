import crypto from "node:crypto";
import type { Pool } from "pg";
import { ensureSchema } from "./db";
import type { HouseholdService } from "./household-service";
import {
  ServiceError,
  VALID_ACCOUNT_TYPES,
  VALID_PLATFORMS,
  type AccountType,
  type DevicePlatform,
  type DevicePolicy,
  type FamilyDevice,
  type GuardianRequest,
  type LatestRequestSummary,
  type PairingCodeRecord,
  type PublicDevice,
  type PublicFamily,
  type SessionRecord,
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
  verifySecret,
} from "./policy-utils";

interface FamilyRow {
  id: string;
  email: string;
  name: string;
  account_type: AccountType;
  password_hash: string;
  created_at: Date | string;
}

interface SessionRow {
  id: string;
  family_id: string;
  expires_at: Date | string;
  created_at: Date | string;
}

interface DeviceRow {
  id: string;
  family_id: string;
  name: string;
  platform: DevicePlatform;
  device_token_hash: string;
  policy_version: number;
  policy: DevicePolicy;
  unlock_available_at: Date | string | null;
  created_at: Date | string;
  last_synced_at: Date | string | null;
}

interface PairingCodeRow {
  code: string;
  family_id: string;
  device_name: string;
  platform: DevicePlatform;
  target_device_id: string | null;
  expires_at: Date | string;
}

interface GuardianRequestRow {
  id: string;
  family_id: string;
  device_id: string;
  device_name: string;
  reason: string;
  status: "pending" | "approved" | "denied";
  created_at: Date | string;
  resolved_at: Date | string | null;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function rowToPublicFamily(row: FamilyRow): PublicFamily {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    accountType: row.account_type === "personal" ? "personal" : "family",
    createdAt: toIso(row.created_at)!,
  };
}

function rowToSession(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    familyId: row.family_id,
    expiresAt: toIso(row.expires_at)!,
    createdAt: toIso(row.created_at)!,
  };
}

function rowToFamilyDevice(row: DeviceRow): FamilyDevice {
  const unlockIso = toIso(row.unlock_available_at) ?? row.policy.unlockAvailableAt ?? null;
  return {
    id: row.id,
    familyId: row.family_id,
    name: row.name,
    platform: row.platform,
    deviceTokenHash: row.device_token_hash,
    policyVersion: row.policy_version,
    policy: {
      ...row.policy,
      unlockAvailableAt: unlockIso,
    },
    createdAt: toIso(row.created_at)!,
    lastSyncedAt: toIso(row.last_synced_at),
  };
}

function rowToPairingCode(row: PairingCodeRow): PairingCodeRecord {
  return {
    code: row.code,
    familyId: row.family_id,
    deviceName: row.device_name,
    platform: row.platform,
    ...(row.target_device_id ? { targetDeviceId: row.target_device_id } : {}),
    expiresAt: toIso(row.expires_at)!,
  };
}

function rowToGuardianRequest(row: GuardianRequestRow): GuardianRequest {
  return {
    id: row.id,
    familyId: row.family_id,
    deviceId: row.device_id,
    deviceName: row.device_name,
    reason: row.reason,
    status: row.status,
    createdAt: toIso(row.created_at)!,
    resolvedAt: toIso(row.resolved_at),
  };
}

export function createPostgresHouseholdService(pool: Pool): HouseholdService {
  const ready = () => ensureSchema(pool);

  const service: HouseholdService = {
    async registerFamily(email, password, name, accountType = "family") {
      await ready();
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
      const id = `fam_${crypto.randomBytes(6).toString("hex")}`;
      const displayName = name.trim() || "Shomer Family";
      const passwordHash = hashSecret(password);

      try {
        const res = await pool.query<FamilyRow>(
          `INSERT INTO families (id, email, name, account_type, password_hash)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, email, name, account_type, password_hash, created_at`,
          [id, normalizedEmail, displayName, accountType, passwordHash]
        );
        return rowToPublicFamily(res.rows[0]);
      } catch (err) {
        const pgErr = err as { code?: string };
        if (pgErr.code === "23505") {
          throw new ServiceError(
            "An account with this email already exists.",
            "EMAIL_EXISTS",
            409
          );
        }
        throw err;
      }
    },

    async loginFamily(email, password) {
      await ready();
      const normalizedEmail = email.trim().toLowerCase();
      const res = await pool.query<FamilyRow>(
        `SELECT id, email, name, account_type, password_hash, created_at
         FROM families
         WHERE email = $1`,
        [normalizedEmail]
      );
      const found = res.rows[0];
      if (!found || !verifySecret(password, found.password_hash)) {
        return null;
      }
      return rowToPublicFamily(found);
    },

    async getFamilyById(familyId) {
      await ready();
      const res = await pool.query<FamilyRow>(
        `SELECT id, email, name, account_type, password_hash, created_at
         FROM families
         WHERE id = $1`,
        [familyId]
      );
      return res.rows[0] ? rowToPublicFamily(res.rows[0]) : null;
    },

    async updateAccountType(familyId, accountType) {
      await ready();
      if (!VALID_ACCOUNT_TYPES.includes(accountType)) {
        throw new ServiceError(
          "Invalid account type. Must be 'personal' or 'family'.",
          "INVALID_ACCOUNT_TYPE",
          400
        );
      }
      const res = await pool.query<FamilyRow>(
        `UPDATE families
         SET account_type = $1
         WHERE id = $2
         RETURNING id, email, name, account_type, password_hash, created_at`,
        [accountType, familyId]
      );
      if (!res.rows[0]) {
        throw new ServiceError("Account not found.", "FAMILY_NOT_FOUND", 404);
      }
      return rowToPublicFamily(res.rows[0]);
    },

    async createSession(familyId, ttlSeconds = 60 * 60 * 24 * 14) {
      await ready();
      const id = `sess_${crypto.randomBytes(16).toString("hex")}`;
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
      const res = await pool.query<SessionRow>(
        `INSERT INTO sessions (id, family_id, expires_at)
         VALUES ($1, $2, $3)
         RETURNING id, family_id, expires_at, created_at`,
        [id, familyId, expiresAt]
      );
      return rowToSession(res.rows[0]);
    },

    async validateSession(sessionId) {
      await ready();
      const res = await pool.query<SessionRow>(
        `SELECT id, family_id, expires_at, created_at
         FROM sessions
         WHERE id = $1 AND expires_at > NOW()`,
        [sessionId]
      );
      return res.rows[0] ? rowToSession(res.rows[0]) : null;
    },

    async revokeSession(sessionId) {
      await ready();
      const res = await pool.query(`DELETE FROM sessions WHERE id = $1`, [sessionId]);
      return (res.rowCount ?? 0) > 0;
    },

    async listDevices(familyId) {
      await ready();
      const res = await pool.query<DeviceRow>(
        `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
         FROM devices
         WHERE family_id = $1
         ORDER BY created_at ASC`,
        [familyId]
      );
      return res.rows.map((r) => toPublicDevice(rowToFamilyDevice(r)));
    },

    async getDevice(familyId, deviceId) {
      await ready();
      const res = await pool.query<DeviceRow>(
        `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
         FROM devices
         WHERE family_id = $1 AND id = $2`,
        [familyId, deviceId]
      );
      return res.rows[0] ? toPublicDevice(rowToFamilyDevice(res.rows[0])) : null;
    },

    async verifyDevicePin(familyId, deviceId, pin) {
      await ready();
      const res = await pool.query<DeviceRow>(
        `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
         FROM devices
         WHERE family_id = $1 AND id = $2`,
        [familyId, deviceId]
      );
      const row = res.rows[0];
      if (!row) return false;
      const hash = row.policy.guardianPinHash;
      if (!hash) return true;
      return verifySecret(pin, hash);
    },

    async verifyDevicePinByToken(deviceToken, pin) {
      await ready();
      const tokenHash = sha256(deviceToken);
      const res = await pool.query<DeviceRow>(
        `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
         FROM devices
         WHERE device_token_hash = $1`,
        [tokenHash]
      );
      const row = res.rows[0];
      if (!row) return null;
      const hash = row.policy.guardianPinHash;
      if (!hash) return { deviceId: row.id, valid: true };
      return { deviceId: row.id, valid: verifySecret(pin, hash) };
    },

    async deleteDevice(familyId, deviceId, guardianPin) {
      await ready();
      const client = await pool.connect();
      let cooldownError: ServiceError | null = null;
      let deleted = false;
      try {
        await client.query("BEGIN");
        const existing = await client.query<DeviceRow>(
          `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
           FROM devices
           WHERE family_id = $1 AND id = $2
           FOR UPDATE`,
          [familyId, deviceId]
        );
        if (!existing.rows[0]) {
          await client.query("COMMIT");
          return false;
        }
        const device = rowToFamilyDevice(existing.rows[0]);
        assertGuardianPinIfLocked(device.policy, guardianPin, "delete this locked device");

        const cooldown = checkTimeDelayCooldown(device.policy, device.policy.unlockAvailableAt);
        if (cooldown) {
          if (cooldown.startedNow) {
            const updatedPolicy: DevicePolicy = {
              ...device.policy,
              unlockAvailableAt: cooldown.unlockAvailableAt,
            };
            await client.query(
              `UPDATE devices
               SET unlock_available_at = $1, policy = $2::jsonb
               WHERE family_id = $3 AND id = $4`,
              [new Date(cooldown.unlockAvailableAt), JSON.stringify(updatedPolicy), familyId, deviceId]
            );
          }
          await client.query("COMMIT");
          cooldownError = cooldown.error;
        } else {
          const res = await client.query(
            `DELETE FROM devices WHERE family_id = $1 AND id = $2`,
            [familyId, deviceId]
          );
          await client.query("COMMIT");
          deleted = (res.rowCount ?? 0) > 0;
        }
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
      if (cooldownError) throw cooldownError;
      return deleted;
    },

    async createPairingCode(familyId, deviceName, platform) {
      await ready();
      if (!VALID_PLATFORMS.has(platform)) {
        throw new ServiceError("Unsupported device platform.", "INVALID_PLATFORM", 400);
      }
      await pool.query(
        `DELETE FROM pairing_codes WHERE family_id = $1 AND expires_at <= NOW()`,
        [familyId]
      );
      const code = randomPairingCode();
      const name = deviceName.trim() || `${platform.toUpperCase()} Device`;
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      const res = await pool.query<PairingCodeRow>(
        `INSERT INTO pairing_codes (code, family_id, device_name, platform, target_device_id, expires_at)
         VALUES ($1, $2, $3, $4, NULL, $5)
         RETURNING code, family_id, device_name, platform, target_device_id, expires_at`,
        [code, familyId, name, platform, expiresAt]
      );
      return rowToPairingCode(res.rows[0]);
    },

    async createPairingCodeForDevice(familyId, deviceId, guardianPin) {
      await ready();
      const client = await pool.connect();
      let cooldownError: ServiceError | null = null;
      let created: PairingCodeRecord | null = null;
      try {
        await client.query("BEGIN");
        const devRes = await client.query<DeviceRow>(
          `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
           FROM devices
           WHERE family_id = $1 AND id = $2
           FOR UPDATE`,
          [familyId, deviceId]
        );
        if (!devRes.rows[0]) {
          await client.query("COMMIT");
          throw new ServiceError("Device not found.", "DEVICE_NOT_FOUND", 404);
        }
        const dev = rowToFamilyDevice(devRes.rows[0]);
        assertGuardianPinIfLocked(
          dev.policy,
          guardianPin,
          "generate a pairing code for this locked device"
        );

        const cooldown = checkTimeDelayCooldown(dev.policy, dev.policy.unlockAvailableAt);
        if (cooldown) {
          if (cooldown.startedNow) {
            const updatedPolicy: DevicePolicy = {
              ...dev.policy,
              unlockAvailableAt: cooldown.unlockAvailableAt,
            };
            await client.query(
              `UPDATE devices
               SET unlock_available_at = $1, policy = $2::jsonb
               WHERE family_id = $3 AND id = $4`,
              [new Date(cooldown.unlockAvailableAt), JSON.stringify(updatedPolicy), familyId, deviceId]
            );
          }
          await client.query("COMMIT");
          cooldownError = cooldown.error;
        } else {
          if (dev.policy.lockMode === "time_delay" && dev.policy.unlockAvailableAt) {
            const clearedPolicy: DevicePolicy = {
              ...dev.policy,
              unlockAvailableAt: null,
            };
            await client.query(
              `UPDATE devices
               SET unlock_available_at = NULL, policy = $1::jsonb
               WHERE family_id = $2 AND id = $3`,
              [JSON.stringify(clearedPolicy), familyId, deviceId]
            );
          }

          await client.query(
            `DELETE FROM pairing_codes WHERE family_id = $1 AND expires_at <= NOW()`,
            [familyId]
          );
          const code = randomPairingCode();
          const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
          const res = await client.query<PairingCodeRow>(
            `INSERT INTO pairing_codes (code, family_id, device_name, platform, target_device_id, expires_at)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING code, family_id, device_name, platform, target_device_id, expires_at`,
            [code, familyId, dev.name, dev.platform, dev.id, expiresAt]
          );
          await client.query("COMMIT");
          created = rowToPairingCode(res.rows[0]);
        }
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
      if (cooldownError) throw cooldownError;
      return created!;
    },

    async pairDevice(code) {
      await ready();
      const normalized = code.trim().toUpperCase();
      // Atomic single-use consumption
      const consumed = await pool.query<PairingCodeRow>(
        `DELETE FROM pairing_codes
         WHERE code = $1 AND expires_at > NOW()
         RETURNING code, family_id, device_name, platform, target_device_id, expires_at`,
        [normalized]
      );
      const record = consumed.rows[0];
      if (!record) {
        throw new ServiceError(
          "Invalid or expired pairing code.",
          "INVALID_PAIRING_CODE",
          400
        );
      }

      const deviceToken = `shmr_tok_${crypto.randomBytes(20).toString("hex")}`;
      const tokenHash = sha256(deviceToken);

      if (record.target_device_id) {
        const updated = await pool.query<DeviceRow>(
          `UPDATE devices
           SET device_token_hash = $1, last_synced_at = NOW()
           WHERE id = $2 AND family_id = $3
           RETURNING id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at`,
          [tokenHash, record.target_device_id, record.family_id]
        );
        if (updated.rows[0]) {
          return {
            device: toPublicDevice(rowToFamilyDevice(updated.rows[0])),
            deviceToken,
          };
        }
      }

      const deviceId = `dev_${crypto.randomBytes(6).toString("hex")}`;
      const policy = defaultPolicy();
      const inserted = await pool.query<DeviceRow>(
        `INSERT INTO devices (id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, last_synced_at)
         VALUES ($1, $2, $3, $4, $5, 1, $6::jsonb, NULL, NOW())
         RETURNING id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at`,
        [deviceId, record.family_id, record.device_name, record.platform, tokenHash, JSON.stringify(policy)]
      );
      return {
        device: toPublicDevice(rowToFamilyDevice(inserted.rows[0])),
        deviceToken,
      };
    },

    async getPolicyByDeviceToken(deviceToken) {
      await ready();
      const tokenHash = sha256(deviceToken);
      const res = await pool.query<DeviceRow>(
        `UPDATE devices
         SET last_synced_at = NOW()
         WHERE device_token_hash = $1
         RETURNING id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at`,
        [tokenHash]
      );
      if (!res.rows[0]) return null;

      const pub = toPublicDevice(rowToFamilyDevice(res.rows[0]));
      const reqRes = await pool.query<GuardianRequestRow>(
        `SELECT id, family_id, device_id, device_name, reason, status, created_at, resolved_at
         FROM guardian_requests
         WHERE device_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [pub.id]
      );
      let latestRequest: LatestRequestSummary | null = null;
      if (reqRes.rows[0]) {
        const latest = rowToGuardianRequest(reqRes.rows[0]);
        latestRequest = {
          id: latest.id,
          status: latest.status,
          reason: latest.reason,
          createdAt: latest.createdAt,
          resolvedAt: latest.resolvedAt,
        };
      }

      return {
        deviceId: pub.id,
        policyVersion: pub.policyVersion,
        policy: pub.policy,
        latestRequest,
      };
    },

    async getPolicyByDeviceId(deviceId) {
      await ready();
      const res = await pool.query<DeviceRow>(
        `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
         FROM devices
         WHERE id = $1`,
        [deviceId]
      );
      if (!res.rows[0]) return null;
      const pub = toPublicDevice(rowToFamilyDevice(res.rows[0]));
      return {
        deviceId: pub.id,
        policyVersion: pub.policyVersion,
        policy: pub.policy,
      };
    },

    async updatePolicyByDeviceToken(deviceToken, rawPatch) {
      await ready();
      const tokenHash = sha256(deviceToken);
      const client = await pool.connect();
      let pub: PublicDevice;
      try {
        await client.query("BEGIN");
        const res = await client.query<DeviceRow>(
          `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
           FROM devices
           WHERE device_token_hash = $1
           FOR UPDATE`,
          [tokenHash]
        );
        if (!res.rows[0]) {
          throw new ServiceError("Unknown device token.", "UNKNOWN_DEVICE_TOKEN", 404);
        }
        const device = rowToFamilyDevice(res.rows[0]);
        const nextPolicy = evaluateDeviceSelfPolicyPatch(device.policy, rawPatch);
        const updated = await client.query<DeviceRow>(
          `UPDATE devices
           SET policy = $1::jsonb,
               policy_version = policy_version + 1,
               last_synced_at = NOW()
           WHERE id = $2
           RETURNING id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at`,
          [JSON.stringify(nextPolicy), device.id]
        );
        await client.query("COMMIT");
        pub = toPublicDevice(rowToFamilyDevice(updated.rows[0]));
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      const reqRes = await pool.query<GuardianRequestRow>(
        `SELECT id, family_id, device_id, device_name, reason, status, created_at, resolved_at
         FROM guardian_requests
         WHERE device_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [pub.id]
      );
      let latestRequest: LatestRequestSummary | null = null;
      if (reqRes.rows[0]) {
        const latest = rowToGuardianRequest(reqRes.rows[0]);
        latestRequest = {
          id: latest.id,
          status: latest.status,
          reason: latest.reason,
          createdAt: latest.createdAt,
          resolvedAt: latest.resolvedAt,
        };
      }

      return {
        deviceId: pub.id,
        policyVersion: pub.policyVersion,
        policy: pub.policy,
        latestRequest,
      };
    },

    async updateDevicePolicy(familyId, deviceId, patch, guardianPin) {
      await ready();
      const client = await pool.connect();
      let cooldownError: ServiceError | null = null;
      let result: PublicDevice | null = null;
      try {
        await client.query("BEGIN");
        const res = await client.query<DeviceRow>(
          `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
           FROM devices
           WHERE family_id = $1 AND id = $2
           FOR UPDATE`,
          [familyId, deviceId]
        );
        if (!res.rows[0]) {
          throw new ServiceError("Device not found.", "DEVICE_NOT_FOUND", 404);
        }

        const device = rowToFamilyDevice(res.rows[0]);
        const outcome = evaluatePolicyUpdate(device.policy, patch, guardianPin);

        if (outcome.kind === "cooldown") {
          if (outcome.startedNow) {
            const updatedPolicy: DevicePolicy = {
              ...device.policy,
              unlockAvailableAt: outcome.unlockAvailableAt,
            };
            await client.query(
              `UPDATE devices
               SET unlock_available_at = $1, policy = $2::jsonb
               WHERE family_id = $3 AND id = $4`,
              [new Date(outcome.unlockAvailableAt), JSON.stringify(updatedPolicy), familyId, deviceId]
            );
            await client.query("COMMIT");
          } else {
            await client.query("ROLLBACK");
          }
          cooldownError = outcome.error;
        } else {
          const updated = await client.query<DeviceRow>(
            `UPDATE devices
             SET policy = $1::jsonb,
                 unlock_available_at = $2,
                 policy_version = policy_version + 1
             WHERE family_id = $3 AND id = $4
             RETURNING id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at`,
            [
              JSON.stringify(outcome.nextPolicy),
              outcome.unlockAvailableAt ? new Date(outcome.unlockAvailableAt) : null,
              familyId,
              deviceId,
            ]
          );
          if (!updated.rows[0]) {
            throw new ServiceError("Device not found.", "DEVICE_NOT_FOUND", 404);
          }
          await client.query("COMMIT");
          result = toPublicDevice(rowToFamilyDevice(updated.rows[0]));
        }
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      if (cooldownError) {
        throw cooldownError;
      }
      return result!;
    },

    async listRequests(familyId) {
      await ready();
      const res = await pool.query<GuardianRequestRow>(
        `SELECT id, family_id, device_id, device_name, reason, status, created_at, resolved_at
         FROM guardian_requests
         WHERE family_id = $1
         ORDER BY created_at DESC
         LIMIT 100`,
        [familyId]
      );
      return res.rows.map(rowToGuardianRequest);
    },

    async submitUnlockRequest(deviceToken, reason) {
      await ready();
      const tokenHash = sha256(deviceToken);
      const devRes = await pool.query<DeviceRow>(
        `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
         FROM devices
         WHERE device_token_hash = $1`,
        [tokenHash]
      );
      if (!devRes.rows[0]) {
        throw new ServiceError("Invalid device token.", "INVALID_DEVICE_TOKEN", 401);
      }
      const device = devRes.rows[0];
      const pendingCountRes = await pool.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM guardian_requests WHERE device_id = $1 AND status = 'pending'`,
        [device.id]
      );
      if (Number(pendingCountRes.rows[0]?.cnt ?? "0") >= 10) {
        throw new ServiceError(
          "Too many pending unlock requests for this device.",
          "TOO_MANY_PENDING_REQUESTS",
          429
        );
      }
      const reqId = `req_${crypto.randomBytes(6).toString("hex")}`;
      const cleanReason = (reason.trim() || "Policy change request").slice(0, 500);

      const res = await pool.query<GuardianRequestRow>(
        `INSERT INTO guardian_requests (id, family_id, device_id, device_name, reason, status)
         VALUES ($1, $2, $3, $4, $5, 'pending')
         RETURNING id, family_id, device_id, device_name, reason, status, created_at, resolved_at`,
        [reqId, device.family_id, device.id, device.name, cleanReason]
      );
      return rowToGuardianRequest(res.rows[0]);
    },

    async resolveUnlockRequest(familyId, requestId, decision, guardianPin) {
      await ready();
      const client = await pool.connect();
      let cooldownError: ServiceError | null = null;
      let resolvedRequest: GuardianRequest | null = null;
      try {
        await client.query("BEGIN");
        const reqRes = await client.query<GuardianRequestRow>(
          `SELECT id, family_id, device_id, device_name, reason, status, created_at, resolved_at
           FROM guardian_requests
           WHERE family_id = $1 AND id = $2
           FOR UPDATE`,
          [familyId, requestId]
        );
        const reqRow = reqRes.rows[0];
        if (!reqRow) {
          throw new ServiceError("Request not found.", "REQUEST_NOT_FOUND", 404);
        }
        if (reqRow.status !== "pending") {
          throw new ServiceError(
            "This unlock request has already been resolved.",
            "REQUEST_ALREADY_RESOLVED",
            409
          );
        }

        const devRes = await client.query<DeviceRow>(
          `SELECT id, family_id, name, platform, device_token_hash, policy_version, policy, unlock_available_at, created_at, last_synced_at
           FROM devices
           WHERE id = $1 AND family_id = $2
           FOR UPDATE`,
          [reqRow.device_id, familyId]
        );
        const devRow = devRes.rows[0];
        if (devRow) {
          const device = rowToFamilyDevice(devRow);
          assertGuardianPinIfLocked(
            device.policy,
            guardianPin,
            "resolve requests on a locked device"
          );

          if (decision === "approved") {
            const cooldown = checkTimeDelayCooldown(device.policy, device.policy.unlockAvailableAt);
            if (cooldown) {
              if (cooldown.startedNow) {
                const updatedPolicy: DevicePolicy = {
                  ...device.policy,
                  unlockAvailableAt: cooldown.unlockAvailableAt,
                };
                await client.query(
                  `UPDATE devices
                   SET unlock_available_at = $1, policy = $2::jsonb
                   WHERE id = $3 AND family_id = $4`,
                  [
                    new Date(cooldown.unlockAvailableAt),
                    JSON.stringify(updatedPolicy),
                    device.id,
                    familyId,
                  ]
                );
                await client.query("COMMIT");
              } else {
                await client.query("ROLLBACK");
              }
              cooldownError = cooldown.error;
            } else {
              const nextPolicy: DevicePolicy = {
                ...device.policy,
                allowRemoteUninstall: true,
                ...(device.policy.lockMode === "time_delay" ? { unlockAvailableAt: null } : {}),
              };
              await client.query(
                `UPDATE devices
                 SET policy = $1::jsonb,
                     unlock_available_at = $2,
                     policy_version = policy_version + 1
                 WHERE id = $3 AND family_id = $4`,
                [
                  JSON.stringify(nextPolicy),
                  nextPolicy.unlockAvailableAt ? new Date(nextPolicy.unlockAvailableAt) : null,
                  device.id,
                  familyId,
                ]
              );
            }
          }
        }

        if (!cooldownError) {
          const updatedReq = await client.query<GuardianRequestRow>(
            `UPDATE guardian_requests
             SET status = $1, resolved_at = NOW()
             WHERE id = $2 AND family_id = $3
             RETURNING id, family_id, device_id, device_name, reason, status, created_at, resolved_at`,
            [decision, requestId, familyId]
          );

          await client.query("COMMIT");
          resolvedRequest = rowToGuardianRequest(updatedReq.rows[0]);
        }
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      if (cooldownError) {
        throw cooldownError;
      }
      return resolvedRequest!;
    },

    async seedDemoFamily() {
      await ready();
      const demoEmail = "demo@shomer.app";
      const existingRes = await pool.query<FamilyRow>(
        `SELECT id, email, name, account_type, password_hash, created_at
         FROM families
         WHERE email = $1`,
        [demoEmail]
      );
      let family: PublicFamily;
      if (existingRes.rows[0]) {
        family = rowToPublicFamily(existingRes.rows[0]);
      } else {
        family = await service.registerFamily(
          demoEmail,
          "ShomerDemo2026!",
          "משפחת שומר",
          "family"
        );

        const p1 = await service.createPairingCode(family.id, "iPhone 16 Pro — עסקי", "ios");
        const d1 = await service.pairDevice(p1.code);
        await service.updateDevicePolicy(family.id, d1.device.id, {
          level: "kosher",
          lockMode: "guardian_pin",
          newGuardianPin: "482910",
        });

        const p2 = await service.createPairingCode(family.id, "Galaxy S26 — טלפון דניאל", "android");
        const d2 = await service.pairDevice(p2.code);
        await service.submitUnlockRequest(d2.deviceToken, "אפשר לפתוח את Pango לחניה?");

        const p3 = await service.createPairingCode(family.id, "מחשב ביתי (Windows)", "windows");
        await service.pairDevice(p3.code);
      }

      const devices: PublicDevice[] = await service.listDevices(family.id);
      return { family, devices };
    },
  };

  return service;
}
