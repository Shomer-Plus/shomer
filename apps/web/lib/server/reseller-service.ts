import crypto from "node:crypto";
import type { Pool } from "pg";
import {
  applyProtectionProfileToPatch,
  isValidProtectionProfileId,
  type ProtectionProfileId,
} from "@/lib/domain/protection-profiles";
import {
  defaultEnforcementModeForPlatform,
  devicePlatformForProvisioning,
  evaluateProvisioningTokenState,
  isValidProvisioningPlatform,
  type EnforcementMode,
  type ProvisioningPlatform,
  type ProvisioningStatus,
} from "@/lib/domain/provisioning";
import {
  canAllocateSeat,
  canManageHousehold,
  canViewReseller,
  normalizeResellerSlug,
  type OperatorPrincipal,
  type OperatorRole,
  type ResellerStatus,
} from "@/lib/domain/tenant-auth";
import { ensureSchema, getDbPool } from "./db";
import {
  ServiceError,
  VALID_ACCOUNT_TYPES,
  type AccountType,
  type DevicePlatform,
  type DevicePolicy,
  type PublicDevice,
  type PublicFamily,
} from "./household-types";
import { defaultPolicy, hashSecret, sha256, toPublicDevice, verifySecret } from "./policy-utils";

export interface ResellerRecord {
  id: string;
  name: string;
  slug: string;
  contactEmail: string;
  seatQuota: number;
  status: ResellerStatus;
  createdAt: string;
}

export interface ManagedHouseholdSummary extends PublicFamily {
  resellerId: string | null;
  deviceCount: number;
}

export interface ResellerSummary {
  reseller: ResellerRecord;
  usedSeats: number;
  remainingSeats: number;
  households: ManagedHouseholdSummary[];
}

export interface RegisterResellerInput {
  name: string;
  slug?: string;
  contactEmail: string;
  adminEmail: string;
  adminPassword: string;
  seatQuota?: number;
}

export interface CreateManagedHouseholdInput {
  email: string;
  password: string;
  name: string;
  accountType?: AccountType;
}

export interface ProvisioningSessionRecord {
  id: string;
  resellerId: string;
  householdId: string;
  deviceName: string;
  platform: ProvisioningPlatform;
  enforcementMode: EnforcementMode;
  profilePreset: ProtectionProfileId;
  status: ProvisioningStatus;
  enrolledDeviceId: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface CreateProvisioningSessionInput {
  householdId: string;
  platform: ProvisioningPlatform;
  profilePreset?: ProtectionProfileId;
  deviceName?: string;
  ttlMinutes?: number;
}

export interface ResellerService {
  registerReseller(
    input: RegisterResellerInput
  ): Promise<{ reseller: ResellerRecord; operator: OperatorPrincipal }>;
  loginOperator(email: string, password: string): Promise<OperatorPrincipal | null>;
  getOperatorById(operatorId: string): Promise<OperatorPrincipal | null>;
  getResellerSummary(
    operator: OperatorPrincipal,
    resellerId: string
  ): Promise<ResellerSummary>;
  createManagedHousehold(
    operator: OperatorPrincipal,
    input: CreateManagedHouseholdInput
  ): Promise<ManagedHouseholdSummary>;
  createProvisioningSession(
    operator: OperatorPrincipal,
    input: CreateProvisioningSessionInput
  ): Promise<{ session: ProvisioningSessionRecord; rawToken: string }>;
  listProvisioningSessions(
    operator: OperatorPrincipal,
    householdId?: string
  ): Promise<ProvisioningSessionRecord[]>;
  enrollWithProvisioningToken(
    rawToken: string
  ): Promise<{ device: PublicDevice; deviceToken: string; session: ProvisioningSessionRecord }>;
  detachHouseholdFromReseller(householdId: string): Promise<boolean>;
}

interface ResellerRow {
  id: string;
  name: string;
  slug: string;
  contact_email: string;
  seat_quota: number;
  status: ResellerStatus;
  created_at: Date | string;
}

interface OperatorRow {
  id: string;
  email: string;
  password_hash: string;
  role: OperatorRole;
  reseller_id: string | null;
  household_id: string | null;
  created_at: Date | string;
}

interface ManagedFamilyRow {
  id: string;
  email: string;
  name: string;
  account_type: AccountType;
  reseller_id: string | null;
  created_at: Date | string;
  device_count: string | number;
}

interface ProvisioningSessionRow {
  id: string;
  reseller_id: string;
  household_id: string;
  device_name: string;
  platform: ProvisioningPlatform;
  enforcement_mode: EnforcementMode;
  profile_preset: ProtectionProfileId;
  token_hash: string;
  status: ProvisioningStatus;
  enrolled_device_id: string | null;
  expires_at: Date | string;
  created_at: Date | string;
}

function rowToProvisioningSession(row: ProvisioningSessionRow): ProvisioningSessionRecord {
  return {
    id: row.id,
    resellerId: row.reseller_id,
    householdId: row.household_id,
    deviceName: row.device_name,
    platform: row.platform,
    enforcementMode: row.enforcement_mode,
    profilePreset: row.profile_preset,
    status: row.status,
    enrolledDeviceId: row.enrolled_device_id,
    expiresAt: toIso(row.expires_at),
    createdAt: toIso(row.created_at),
  };
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function rowToReseller(row: ResellerRow): ResellerRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    contactEmail: row.contact_email,
    seatQuota: Number(row.seat_quota),
    status: row.status === "suspended" ? "suspended" : "active",
    createdAt: toIso(row.created_at),
  };
}

function rowToOperator(row: OperatorRow): OperatorPrincipal {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    resellerId: row.reseller_id,
    householdId: row.household_id,
  };
}

function isPgUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

export function createPostgresResellerService(pool: Pool): ResellerService {
  const ready = () => ensureSchema(pool);

  return {
    async registerReseller(input) {
      await ready();
      const name = input.name.trim();
      const contactEmail = input.contactEmail.trim().toLowerCase();
      const adminEmail = input.adminEmail.trim().toLowerCase();
      const slug = normalizeResellerSlug(input.slug || name);
      const seatQuota = Math.max(1, Math.min(10_000, Math.round(input.seatQuota ?? 10)));

      if (!name || !slug) {
        throw new ServiceError("Reseller name is required.", "INVALID_RESELLER", 400);
      }
      if (!contactEmail.includes("@") || !adminEmail.includes("@") || input.adminPassword.length < 8) {
        throw new ServiceError(
          "Valid contact/admin email and password (min 8 chars) are required.",
          "INVALID_CREDENTIALS",
          400
        );
      }

      const resellerId = `res_${crypto.randomBytes(6).toString("hex")}`;
      const operatorId = `op_${crypto.randomBytes(6).toString("hex")}`;
      const passwordHash = hashSecret(input.adminPassword);

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const resInsert = await client.query<ResellerRow>(
          `INSERT INTO resellers (id, name, slug, contact_email, seat_quota, status)
           VALUES ($1, $2, $3, $4, $5, 'active')
           RETURNING id, name, slug, contact_email, seat_quota, status, created_at`,
          [resellerId, name, slug, contactEmail, seatQuota]
        );
        const opInsert = await client.query<OperatorRow>(
          `INSERT INTO operators (id, email, password_hash, role, reseller_id, household_id)
           VALUES ($1, $2, $3, 'reseller_admin', $4, NULL)
           RETURNING id, email, password_hash, role, reseller_id, household_id, created_at`,
          [operatorId, adminEmail, passwordHash, resellerId]
        );
        await client.query("COMMIT");
        return {
          reseller: rowToReseller(resInsert.rows[0]),
          operator: rowToOperator(opInsert.rows[0]),
        };
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        if (isPgUniqueViolation(err)) {
          throw new ServiceError(
            "A reseller slug or operator email already exists.",
            "RESELLER_EXISTS",
            409
          );
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async loginOperator(email, password) {
      await ready();
      const normalized = email.trim().toLowerCase();
      const result = await pool.query<OperatorRow>(
        `SELECT id, email, password_hash, role, reseller_id, household_id, created_at
         FROM operators
         WHERE email = $1`,
        [normalized]
      );
      const row = result.rows[0];
      if (!row || !verifySecret(password, row.password_hash)) {
        return null;
      }
      return rowToOperator(row);
    },

    async getOperatorById(operatorId) {
      await ready();
      const result = await pool.query<OperatorRow>(
        `SELECT id, email, password_hash, role, reseller_id, household_id, created_at
         FROM operators
         WHERE id = $1`,
        [operatorId]
      );
      const row = result.rows[0];
      return row ? rowToOperator(row) : null;
    },

    async getResellerSummary(operator, resellerId) {
      await ready();
      if (!canViewReseller(operator, resellerId)) {
        throw new ServiceError(
          "You do not have permission to access this reseller tenant.",
          "FORBIDDEN_TENANT",
          403
        );
      }

      const resResult = await pool.query<ResellerRow>(
        `SELECT id, name, slug, contact_email, seat_quota, status, created_at
         FROM resellers
         WHERE id = $1`,
        [resellerId]
      );
      const resellerRow = resResult.rows[0];
      if (!resellerRow) {
        throw new ServiceError("Reseller not found.", "RESELLER_NOT_FOUND", 404);
      }

      const householdsResult = await pool.query<ManagedFamilyRow>(
        `SELECT f.id, f.email, f.name, f.account_type, f.reseller_id, f.created_at,
                COUNT(d.id) AS device_count
         FROM families f
         LEFT JOIN devices d ON d.family_id = f.id
         WHERE f.reseller_id = $1
         GROUP BY f.id
         ORDER BY f.created_at DESC`,
        [resellerId]
      );

      const reseller = rowToReseller(resellerRow);
      const households: ManagedHouseholdSummary[] = householdsResult.rows.map((r) => ({
        id: r.id,
        email: r.email,
        name: r.name,
        accountType: r.account_type === "personal" ? "personal" : "family",
        resellerId: r.reseller_id,
        deviceCount: Number(r.device_count ?? 0),
        createdAt: toIso(r.created_at),
      }));

      const usedSeats = households.reduce((sum, h) => sum + Math.max(1, h.deviceCount), 0);
      return {
        reseller,
        usedSeats,
        remainingSeats: Math.max(0, reseller.seatQuota - usedSeats),
        households,
      };
    },

    async createManagedHousehold(operator, input) {
      await ready();
      if (operator.role !== "reseller_admin" || !operator.resellerId) {
        throw new ServiceError(
          "Only an authenticated Reseller Admin can create managed Households.",
          "FORBIDDEN_TENANT",
          403
        );
      }

      const normalizedEmail = input.email.trim().toLowerCase();
      const accountType: AccountType = input.accountType ?? "personal";
      if (!normalizedEmail.includes("@") || input.password.length < 6) {
        throw new ServiceError(
          "Invalid customer email or password (minimum 6 characters).",
          "INVALID_CREDENTIALS",
          400
        );
      }
      if (!VALID_ACCOUNT_TYPES.includes(accountType)) {
        throw new ServiceError("Invalid account type.", "INVALID_ACCOUNT_TYPE", 400);
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const resLock = await client.query<ResellerRow>(
          `SELECT id, name, slug, contact_email, seat_quota, status, created_at
           FROM resellers
           WHERE id = $1
           FOR UPDATE`,
          [operator.resellerId]
        );
        const reseller = resLock.rows[0] ? rowToReseller(resLock.rows[0]) : null;
        if (!reseller) {
          throw new ServiceError("Reseller not found.", "RESELLER_NOT_FOUND", 404);
        }

        const countRes = await client.query<{ used: string }>(
          `SELECT COALESCE(SUM(GREATEST(1, dc.cnt)), 0)::text AS used
           FROM families f
           LEFT JOIN (
             SELECT family_id, COUNT(*)::int AS cnt FROM devices GROUP BY family_id
           ) dc ON dc.family_id = f.id
           WHERE f.reseller_id = $1`,
          [reseller.id]
        );
        const usedSeats = Number(countRes.rows[0]?.used ?? 0);
        if (!canAllocateSeat({ status: reseller.status, seatQuota: reseller.seatQuota, usedSeats })) {
          throw new ServiceError(
            "Reseller seat quota exceeded or account suspended.",
            "SEAT_QUOTA_EXCEEDED",
            402
          );
        }

        const familyId = `fam_${crypto.randomBytes(6).toString("hex")}`;
        const inserted = await client.query<ManagedFamilyRow>(
          `INSERT INTO families (id, email, name, account_type, reseller_id, password_hash)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, email, name, account_type, reseller_id, created_at, 0 AS device_count`,
          [
            familyId,
            normalizedEmail,
            input.name.trim() || "Shomer Customer",
            accountType,
            reseller.id,
            hashSecret(input.password),
          ]
        );
        await client.query("COMMIT");

        const row = inserted.rows[0];
        return {
          id: row.id,
          email: row.email,
          name: row.name,
          accountType: row.account_type === "personal" ? "personal" : "family",
          resellerId: row.reseller_id,
          deviceCount: 0,
          createdAt: toIso(row.created_at),
        };
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        if (isPgUniqueViolation(err)) {
          throw new ServiceError(
            "A household with this email already exists.",
            "EMAIL_EXISTS",
            409
          );
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async createProvisioningSession(operator, input) {
      await ready();
      if (!isValidProvisioningPlatform(input.platform)) {
        throw new ServiceError("Invalid provisioning platform.", "INVALID_PLATFORM", 400);
      }
      const profilePreset: ProtectionProfileId = input.profilePreset ?? "kosher_business";
      if (!isValidProtectionProfileId(profilePreset)) {
        throw new ServiceError("Invalid protection profile preset.", "INVALID_PROFILE", 400);
      }

      const famRes = await pool.query<{ id: string; reseller_id: string | null }>(
        `SELECT id, reseller_id FROM families WHERE id = $1`,
        [input.householdId]
      );
      const fam = famRes.rows[0];
      if (!fam) {
        throw new ServiceError("Household not found.", "HOUSEHOLD_NOT_FOUND", 404);
      }
      if (!canManageHousehold(operator, { id: fam.id, resellerId: fam.reseller_id }) || !fam.reseller_id) {
        throw new ServiceError(
          "You do not have permission to provision devices for this household.",
          "FORBIDDEN_TENANT",
          403
        );
      }

      const resellerRes = await pool.query<{ status: string }>(
        `SELECT status FROM resellers WHERE id = $1`,
        [fam.reseller_id]
      );
      if (resellerRes.rows[0]?.status !== "active") {
        throw new ServiceError("Reseller account is suspended.", "RESELLER_SUSPENDED", 403);
      }

      const id = `prov_${crypto.randomBytes(6).toString("hex")}`;
      const rawToken = `shmr_prov_${crypto.randomBytes(18).toString("hex")}`;
      const enforcementMode = defaultEnforcementModeForPlatform(input.platform);
      const rawTtl = typeof input.ttlMinutes === "number" && Number.isFinite(input.ttlMinutes) ? input.ttlMinutes : 30;
      const ttlMinutes = Math.min(1440, rawTtl);
      const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
      const deviceName = input.deviceName?.trim() || `${input.platform.toUpperCase()} Device`;

      const inserted = await pool.query<ProvisioningSessionRow>(
        `INSERT INTO provisioning_sessions
           (id, reseller_id, household_id, device_name, platform, enforcement_mode, profile_preset, token_hash, status, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9)
         RETURNING id, reseller_id, household_id, device_name, platform, enforcement_mode, profile_preset, token_hash, status, enrolled_device_id, expires_at, created_at`,
        [
          id,
          fam.reseller_id,
          fam.id,
          deviceName,
          input.platform,
          enforcementMode,
          profilePreset,
          sha256(rawToken),
          expiresAt,
        ]
      );

      return {
        session: rowToProvisioningSession(inserted.rows[0]),
        rawToken,
      };
    },

    async listProvisioningSessions(operator, householdId) {
      await ready();
      if (operator.role !== "reseller_admin" || !operator.resellerId) {
        throw new ServiceError("Reseller authentication required.", "FORBIDDEN_TENANT", 403);
      }
      const res = householdId
        ? await pool.query<ProvisioningSessionRow>(
            `SELECT id, reseller_id, household_id, device_name, platform, enforcement_mode, profile_preset, token_hash, status, enrolled_device_id, expires_at, created_at
             FROM provisioning_sessions
             WHERE reseller_id = $1 AND household_id = $2
             ORDER BY created_at DESC
             LIMIT 50`,
            [operator.resellerId, householdId]
          )
        : await pool.query<ProvisioningSessionRow>(
            `SELECT id, reseller_id, household_id, device_name, platform, enforcement_mode, profile_preset, token_hash, status, enrolled_device_id, expires_at, created_at
             FROM provisioning_sessions
             WHERE reseller_id = $1
             ORDER BY created_at DESC
             LIMIT 50`,
            [operator.resellerId]
          );
      return res.rows.map(rowToProvisioningSession);
    },

    async enrollWithProvisioningToken(rawToken) {
      await ready();
      const trimmed = rawToken.trim();
      if (!trimmed) {
        throw new ServiceError("Provisioning token is required.", "INVALID_PROVISIONING_TOKEN", 400);
      }
      const tokenHash = sha256(trimmed);

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const found = await client.query<ProvisioningSessionRow>(
          `SELECT id, reseller_id, household_id, device_name, platform, enforcement_mode, profile_preset, token_hash, status, enrolled_device_id, expires_at, created_at
           FROM provisioning_sessions
           WHERE token_hash = $1
           FOR UPDATE`,
          [tokenHash]
        );
        const row = found.rows[0];
        if (!row) {
          throw new ServiceError("Invalid provisioning token.", "INVALID_PROVISIONING_TOKEN", 400);
        }

        // Enforce reseller seat quota under FOR UPDATE lock when enrolling an additional device into a household
        const resLock = await client.query<ResellerRow>(
          `SELECT id, name, slug, contact_email, seat_quota, status, created_at
           FROM resellers WHERE id = $1 FOR UPDATE`,
          [row.reseller_id]
        );
        const lockedReseller = resLock.rows[0] ? rowToReseller(resLock.rows[0]) : null;
        if (!lockedReseller || lockedReseller.status !== "active") {
          throw new ServiceError("Reseller account is suspended or inactive.", "RESELLER_SUSPENDED", 403);
        }
        const householdDevRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM devices WHERE family_id = $1`,
          [row.household_id]
        );
        if (Number(householdDevRes.rows[0]?.cnt ?? 0) >= 1) {
          const usedRes = await client.query<{ used: string }>(
            `SELECT COALESCE(SUM(GREATEST(1, dc.cnt)), 0)::text AS used
             FROM families f
             LEFT JOIN (
               SELECT family_id, COUNT(*)::int AS cnt FROM devices GROUP BY family_id
             ) dc ON dc.family_id = f.id
             WHERE f.reseller_id = $1`,
            [lockedReseller.id]
          );
          const usedSeats = Number(usedRes.rows[0]?.used ?? 0);
          if (!canAllocateSeat({ status: lockedReseller.status, seatQuota: lockedReseller.seatQuota, usedSeats })) {
            throw new ServiceError(
              "Reseller seat quota exceeded or account suspended.",
              "SEAT_QUOTA_EXCEEDED",
              402
            );
          }
        }

        const tokenState = evaluateProvisioningTokenState({
          status: row.status,
          expiresAt: toIso(row.expires_at),
        });
        if (tokenState === "already_used") {
          throw new ServiceError(
            "This provisioning token has already been used.",
            "PROVISIONING_ALREADY_USED",
            409
          );
        }
        if (tokenState === "expired") {
          await client.query(`UPDATE provisioning_sessions SET status = 'expired' WHERE id = $1`, [
            row.id,
          ]);
          await client.query("COMMIT");
          throw new ServiceError(
            "This provisioning session has expired.",
            "PROVISIONING_EXPIRED",
            410
          );
        }

        // Prevent cross-tenant enrollment if household detached from reseller or reseller was suspended
        const tenantCheck = await client.query<{ reseller_id: string | null; reseller_status: string | null }>(
          `SELECT f.reseller_id, r.status AS reseller_status
           FROM families f
           LEFT JOIN resellers r ON r.id = f.reseller_id
           WHERE f.id = $1`,
          [row.household_id]
        );
        const tenant = tenantCheck.rows[0];
        if (!tenant || tenant.reseller_id !== row.reseller_id || tenant.reseller_status !== "active") {
          await client.query(`UPDATE provisioning_sessions SET status = 'expired' WHERE id = $1`, [
            row.id,
          ]);
          await client.query("COMMIT");
          throw new ServiceError(
            "Provisioning session is no longer authorized for this household.",
            "FORBIDDEN_TENANT",
            403
          );
        }

        const deviceId = `dev_${crypto.randomBytes(6).toString("hex")}`;
        const deviceToken = `shmr_tok_${crypto.randomBytes(20).toString("hex")}`;
        const devicePlatform: DevicePlatform = devicePlatformForProvisioning(row.platform);
        const presetPatch = applyProtectionProfileToPatch(row.profile_preset);
        const policy: DevicePolicy = {
          ...defaultPolicy(),
          ...presetPatch,
        };
        const nowIso = new Date().toISOString();

        await client.query(
          `INSERT INTO devices
             (id, family_id, name, platform, device_token_hash, policy_version, policy, enforcement_mode, last_synced_at)
           VALUES ($1, $2, $3, $4, $5, 1, $6::jsonb, $7, $8)`,
          [
            deviceId,
            row.household_id,
            row.device_name,
            devicePlatform,
            sha256(deviceToken),
            JSON.stringify(policy),
            row.enforcement_mode,
            nowIso,
          ]
        );

        const updatedSession = await client.query<ProvisioningSessionRow>(
          `UPDATE provisioning_sessions
           SET status = 'enrolled', enrolled_device_id = $1
           WHERE id = $2
           RETURNING id, reseller_id, household_id, device_name, platform, enforcement_mode, profile_preset, token_hash, status, enrolled_device_id, expires_at, created_at`,
          [deviceId, row.id]
        );
        await client.query("COMMIT");

        const device = toPublicDevice({
          id: deviceId,
          familyId: row.household_id,
          name: row.device_name,
          platform: devicePlatform,
          deviceTokenHash: sha256(deviceToken),
          policyVersion: 1,
          policy,
          createdAt: nowIso,
          lastSyncedAt: nowIso,
        });

        return {
          device,
          deviceToken,
          session: rowToProvisioningSession(updatedSession.rows[0]),
        };
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    },

    async detachHouseholdFromReseller(householdId) {
      await ready();
      const res = await pool.query(
        `UPDATE families SET reseller_id = NULL WHERE id = $1 AND reseller_id IS NOT NULL`,
        [householdId]
      );
      if ((res.rowCount ?? 0) > 0) {
        await pool.query(
          `UPDATE provisioning_sessions SET status = 'expired' WHERE household_id = $1 AND status = 'pending'`,
          [householdId]
        );
        return true;
      }
      return false;
    },
  };
}

let cachedResellerKey: string | null = null;
let cachedResellerService: ResellerService | null = null;

export function getResellerService(): ResellerService {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new ServiceError(
      "Reseller Portal requires PostgreSQL (DATABASE_URL).",
      "DATABASE_REQUIRED",
      503
    );
  }
  if (!cachedResellerService || cachedResellerKey !== databaseUrl) {
    cachedResellerService = createPostgresResellerService(getDbPool(databaseUrl));
    cachedResellerKey = databaseUrl;
  }
  return cachedResellerService;
}
