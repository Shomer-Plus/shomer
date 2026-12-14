import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  evaluateSubscriptionCapabilities,
  transitionOnPaymentFailure,
  transitionOnPaymentRecovered,
  type SubscriptionState,
} from "@/lib/domain/seat-billing";
import {
  createManualInvoiceBillingProvider,
  createPostgresBillingService,
} from "@/lib/server/billing-service";
import { getDbPool } from "@/lib/server/db";
import { createPostgresHouseholdService } from "@/lib/server/household-service";

describe("Slice 6 — Pure Domain Seam: lib/domain/seat-billing (ADR-0005 Never-Drop-Protection)", () => {
  it("NEVER drops device protection on payment failure or expired grace period", () => {
    const t0 = Date.parse("2026-12-01T00:00:00.000Z");
    const active: SubscriptionState = {
      planCode: "managed_family",
      status: "active",
      seatLimit: 5,
      graceUntil: null,
    };

    // Day 0: Payment fails -> enters 14-day past_due_grace
    const grace = transitionOnPaymentFailure(active, t0, 14);
    expect(grace.status).toBe("past_due_grace");
    expect(grace.graceUntil).toBe("2026-12-15T00:00:00.000Z");

    const duringGrace = evaluateSubscriptionCapabilities(grace, Date.parse("2026-12-05T00:00:00.000Z"));
    expect(duringGrace.protectionActive).toBe(true);
    expect(duringGrace.canMutatePolicy).toBe(true);
    expect(duringGrace.showBillingWarning).toBe(true);

    // Day 20: Grace expired -> read_only_protected (policy edits pause, protection STILL 100% ON!)
    const afterGrace = evaluateSubscriptionCapabilities(grace, Date.parse("2026-12-20T00:00:00.000Z"));
    expect(afterGrace.effectiveStatus).toBe("read_only_protected");
    expect(afterGrace.protectionActive).toBe(true);
    expect(afterGrace.canMutatePolicy).toBe(false);
    expect(afterGrace.showBillingWarning).toBe(true);

    // Payment recovers -> back to active with full policy editing
    const recovered = transitionOnPaymentRecovered(grace);
    expect(recovered.status).toBe("active");
    expect(recovered.graceUntil).toBeNull();
    expect(evaluateSubscriptionCapabilities(recovered, t0).canMutatePolicy).toBe(true);
  });

  it("keeps community_free tier permanently protected with zero billing warnings", () => {
    const freeSub: SubscriptionState = {
      planCode: "community_free",
      status: "free",
      seatLimit: 3,
      graceUntil: null,
    };
    const caps = evaluateSubscriptionCapabilities(freeSub, Date.now());
    expect(caps.protectionActive).toBe(true);
    expect(caps.canMutatePolicy).toBe(true);
    expect(caps.showBillingWarning).toBe(false);
  });
});

describe("Slice 6 — Service Seam: PostgresBillingService & ManualInvoiceProvider", () => {
  const pgUrl = process.env.DATABASE_URL?.trim();

  it.skipIf(!pgUrl)(
    "persists subscriptions, transitions to grace on failed payment while keeping protection active, and recovers cleanly",
    async () => {
      const pool = getDbPool(pgUrl!);
      const householdSvc = createPostgresHouseholdService(pool);
      const billingSvc = createPostgresBillingService(pool, createManualInvoiceBillingProvider());
      const suffix = crypto.randomBytes(4).toString("hex");

      const fam = await householdSvc.registerFamily(
        `billing-${suffix}@shomer.app`,
        "BillingPass123!",
        "Billing Test Family"
      );

      const initial = await billingSvc.getOrCreateSubscription("household", fam.id);
      expect(initial.planCode).toBe("community_free");
      expect(initial.status).toBe("free");
      expect(initial.capabilities.protectionActive).toBe(true);

      const upgraded = await billingSvc.activatePlan("household", fam.id, "managed_family", 5);
      expect(upgraded.status).toBe("active");
      expect(upgraded.seatLimit).toBe(5);

      const failed = await billingSvc.recordPaymentFailure("household", fam.id);
      expect(failed.status).toBe("past_due_grace");
      expect(failed.capabilities.protectionActive).toBe(true);
      expect(failed.capabilities.showBillingWarning).toBe(true);

      const recovered = await billingSvc.recordPaymentRecovered("household", fam.id);
      expect(recovered.status).toBe("active");
      expect(recovered.capabilities.showBillingWarning).toBe(false);
    }
  );
});
