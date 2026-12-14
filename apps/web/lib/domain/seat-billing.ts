/**
 * Pure Domain Module: Seat Billing & Never-Drop-Protection Grace State Machine
 * (Slice 6 / Issue #6 / ADR-0005).
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 *
 * HARD INVARIANT: `protectionActive` is ALWAYS `true`. A failed payment or expired
 * grace period NEVER disables content filtering on a child's or family's Device.
 */

export type SubscriptionOwnerType = "household" | "reseller";

export type PlanCode =
  | "community_free"
  | "managed_personal"
  | "managed_family"
  | "reseller_wholesale";

export type SubscriptionStatus =
  | "free"
  | "active"
  | "past_due_grace"
  | "read_only_protected";

export interface SubscriptionState {
  planCode: PlanCode;
  status: SubscriptionStatus;
  seatLimit: number;
  graceUntil: string | null;
}

export interface SubscriptionCapabilities {
  /** Always true per ADR-0005 Never-Drop-Protection invariant. */
  protectionActive: true;
  canMutatePolicy: boolean;
  showBillingWarning: boolean;
  effectiveStatus: SubscriptionStatus;
}

export function evaluateSubscriptionCapabilities(
  sub: SubscriptionState,
  nowMs: number = Date.now()
): SubscriptionCapabilities {
  if (sub.status === "free" || sub.status === "active") {
    return {
      protectionActive: true,
      canMutatePolicy: true,
      showBillingWarning: false,
      effectiveStatus: sub.status,
    };
  }

  if (sub.status === "past_due_grace") {
    const graceMs = sub.graceUntil ? Date.parse(sub.graceUntil) : NaN;
    if (Number.isFinite(graceMs) && graceMs > nowMs) {
      return {
        protectionActive: true,
        canMutatePolicy: true,
        showBillingWarning: true,
        effectiveStatus: "past_due_grace",
      };
    }
    return {
      protectionActive: true,
      canMutatePolicy: false,
      showBillingWarning: true,
      effectiveStatus: "read_only_protected",
    };
  }

  return {
    protectionActive: true,
    canMutatePolicy: false,
    showBillingWarning: true,
    effectiveStatus: "read_only_protected",
  };
}

export function transitionOnPaymentFailure(
  sub: SubscriptionState,
  nowMs: number = Date.now(),
  graceDays: number = 14
): SubscriptionState {
  if (sub.status === "free") {
    return sub;
  }
  const clampedDays = Math.max(1, Math.min(90, Math.round(graceDays)));
  const graceUntil =
    sub.status === "past_due_grace" && sub.graceUntil
      ? sub.graceUntil
      : new Date(nowMs + clampedDays * 24 * 60 * 60 * 1000).toISOString();

  const graceMs = Date.parse(graceUntil);
  if (Number.isFinite(graceMs) && graceMs <= nowMs) {
    return {
      ...sub,
      status: "read_only_protected",
      graceUntil,
    };
  }

  return {
    ...sub,
    status: "past_due_grace",
    graceUntil,
  };
}

export function transitionOnPaymentRecovered(sub: SubscriptionState): SubscriptionState {
  return {
    ...sub,
    status: sub.planCode === "community_free" ? "free" : "active",
    graceUntil: null,
  };
}
