import crypto from "node:crypto";
import type { Pool } from "pg";
import {
  evaluateSubscriptionCapabilities,
  transitionOnPaymentFailure,
  transitionOnPaymentRecovered,
  type PlanCode,
  type SubscriptionCapabilities,
  type SubscriptionOwnerType,
  type SubscriptionStatus,
} from "@/lib/domain/seat-billing";
import { ensureSchema, getDbPool } from "./db";
import { ServiceError } from "./household-types";

export interface BillingCheckoutSession {
  provider: string;
  referenceId: string;
  checkoutUrl: string | null;
}

export interface BillingProvider {
  readonly name: string;
  createCheckoutSession(params: {
    ownerType: SubscriptionOwnerType;
    ownerId: string;
    planCode: PlanCode;
    seatLimit: number;
  }): Promise<BillingCheckoutSession>;
}

export function createManualInvoiceBillingProvider(): BillingProvider {
  return {
    name: "manual_invoice",
    async createCheckoutSession({ ownerType, ownerId, planCode, seatLimit }) {
      return {
        provider: "manual_invoice",
        referenceId: `inv_${ownerType}_${ownerId}_${planCode}_${seatLimit}_${crypto.randomBytes(4).toString("hex")}`,
        checkoutUrl: null,
      };
    },
  };
}

export interface SubscriptionRecord {
  id: string;
  ownerType: SubscriptionOwnerType;
  ownerId: string;
  planCode: PlanCode;
  seatLimit: number;
  status: SubscriptionStatus;
  graceUntil: string | null;
  providerRef: string | null;
  updatedAt: string;
  capabilities: SubscriptionCapabilities;
}

export interface BillingService {
  getOrCreateSubscription(
    ownerType: SubscriptionOwnerType,
    ownerId: string
  ): Promise<SubscriptionRecord>;
  activatePlan(
    ownerType: SubscriptionOwnerType,
    ownerId: string,
    planCode: PlanCode,
    seatLimit: number
  ): Promise<SubscriptionRecord>;
  recordPaymentFailure(
    ownerType: SubscriptionOwnerType,
    ownerId: string,
    graceDays?: number
  ): Promise<SubscriptionRecord>;
  recordPaymentRecovered(
    ownerType: SubscriptionOwnerType,
    ownerId: string
  ): Promise<SubscriptionRecord>;
}

interface SubscriptionRow {
  id: string;
  owner_type: SubscriptionOwnerType;
  owner_id: string;
  plan_code: PlanCode;
  seat_limit: number;
  status: SubscriptionStatus;
  grace_until: Date | string | null;
  provider_ref: string | null;
  updated_at: Date | string;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function rowToRecord(row: SubscriptionRow): SubscriptionRecord {
  const graceUntil = toIso(row.grace_until);
  const capabilities = evaluateSubscriptionCapabilities({
    planCode: row.plan_code,
    status: row.status,
    seatLimit: Number(row.seat_limit),
    graceUntil,
  });
  return {
    id: row.id,
    ownerType: row.owner_type,
    ownerId: row.owner_id,
    planCode: row.plan_code,
    seatLimit: Number(row.seat_limit),
    status: row.status,
    graceUntil,
    providerRef: row.provider_ref,
    updatedAt: toIso(row.updated_at)!,
    capabilities,
  };
}

export function createPostgresBillingService(
  pool: Pool,
  provider: BillingProvider = createManualInvoiceBillingProvider()
): BillingService {
  const ready = () => ensureSchema(pool);

  return {
    async getOrCreateSubscription(ownerType, ownerId) {
      await ready();
      const existing = await pool.query<SubscriptionRow>(
        `SELECT id, owner_type, owner_id, plan_code, seat_limit, status, grace_until, provider_ref, updated_at
         FROM subscriptions
         WHERE owner_type = $1 AND owner_id = $2`,
        [ownerType, ownerId]
      );
      if (existing.rows[0]) {
        return rowToRecord(existing.rows[0]);
      }

      const id = `sub_${crypto.randomBytes(6).toString("hex")}`;
      const defaultSeatLimit = ownerType === "reseller" ? 10 : 3;
      const inserted = await pool.query<SubscriptionRow>(
        `INSERT INTO subscriptions (id, owner_type, owner_id, plan_code, seat_limit, status)
         VALUES ($1, $2, $3, 'community_free', $4, 'free')
         ON CONFLICT (owner_type, owner_id) DO UPDATE SET updated_at = subscriptions.updated_at
         RETURNING id, owner_type, owner_id, plan_code, seat_limit, status, grace_until, provider_ref, updated_at`,
        [id, ownerType, ownerId, defaultSeatLimit]
      );
      return rowToRecord(inserted.rows[0]);
    },

    async activatePlan(ownerType, ownerId, planCode, seatLimit) {
      await ready();
      const clampedSeats = Math.max(1, Math.min(10_000, Math.round(seatLimit)));
      const checkout = await provider.createCheckoutSession({
        ownerType,
        ownerId,
        planCode,
        seatLimit: clampedSeats,
      });
      const status: SubscriptionStatus = planCode === "community_free" ? "free" : "active";
      const id = `sub_${crypto.randomBytes(6).toString("hex")}`;

      const res = await pool.query<SubscriptionRow>(
        `INSERT INTO subscriptions (id, owner_type, owner_id, plan_code, seat_limit, status, grace_until, provider_ref, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, NOW())
         ON CONFLICT (owner_type, owner_id) DO UPDATE
           SET plan_code = EXCLUDED.plan_code,
               seat_limit = EXCLUDED.seat_limit,
               status = EXCLUDED.status,
               grace_until = NULL,
               provider_ref = EXCLUDED.provider_ref,
               updated_at = NOW()
         RETURNING id, owner_type, owner_id, plan_code, seat_limit, status, grace_until, provider_ref, updated_at`,
        [id, ownerType, ownerId, planCode, clampedSeats, status, checkout.referenceId]
      );
      return rowToRecord(res.rows[0]);
    },

    async recordPaymentFailure(ownerType, ownerId, graceDays = 14) {
      await ready();
      const current = await this.getOrCreateSubscription(ownerType, ownerId);
      const next = transitionOnPaymentFailure(
        {
          planCode: current.planCode,
          status: current.status,
          seatLimit: current.seatLimit,
          graceUntil: current.graceUntil,
        },
        Date.now(),
        graceDays
      );

      const res = await pool.query<SubscriptionRow>(
        `UPDATE subscriptions
         SET status = $1, grace_until = $2, updated_at = NOW()
         WHERE owner_type = $3 AND owner_id = $4
         RETURNING id, owner_type, owner_id, plan_code, seat_limit, status, grace_until, provider_ref, updated_at`,
        [next.status, next.graceUntil, ownerType, ownerId]
      );
      return rowToRecord(res.rows[0]);
    },

    async recordPaymentRecovered(ownerType, ownerId) {
      await ready();
      const current = await this.getOrCreateSubscription(ownerType, ownerId);
      const next = transitionOnPaymentRecovered({
        planCode: current.planCode,
        status: current.status,
        seatLimit: current.seatLimit,
        graceUntil: current.graceUntil,
      });

      const res = await pool.query<SubscriptionRow>(
        `UPDATE subscriptions
         SET status = $1, grace_until = NULL, updated_at = NOW()
         WHERE owner_type = $2 AND owner_id = $3
         RETURNING id, owner_type, owner_id, plan_code, seat_limit, status, grace_until, provider_ref, updated_at`,
        [next.status, ownerType, ownerId]
      );
      return rowToRecord(res.rows[0]);
    },
  };
}

let cachedBillingKey: string | null = null;
let cachedBillingService: BillingService | null = null;

export function getBillingService(): BillingService {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new ServiceError("Billing requires PostgreSQL (DATABASE_URL).", "DATABASE_REQUIRED", 503);
  }
  if (!cachedBillingService || cachedBillingKey !== databaseUrl) {
    cachedBillingService = createPostgresBillingService(getDbPool(databaseUrl));
    cachedBillingKey = databaseUrl;
  }
  return cachedBillingService;
}
