import crypto from "node:crypto";
import type { Pool } from "pg";
import {
  canAllocateSeat,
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
  type PublicFamily,
} from "./household-types";
import { hashSecret, verifySecret } from "./policy-utils";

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
          `SELECT COUNT(*)::text AS used FROM families WHERE reseller_id = $1`,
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
