/**
 * Pure Domain Module: Multi-Tenant B2B/B2C RBAC & Seat Isolation (Slice 2 / Issue #3 / ADR-0002).
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export type OperatorRole = "super_admin" | "reseller_admin" | "household_owner";

export type ResellerStatus = "active" | "suspended";

export interface OperatorPrincipal {
  id: string;
  email: string;
  role: OperatorRole;
  resellerId: string | null;
  householdId: string | null;
}

export interface HouseholdTenantRef {
  id: string;
  resellerId: string | null;
}

export interface ResellerSeatState {
  status: ResellerStatus;
  seatQuota: number;
  usedSeats: number;
}

export function canViewReseller(
  operator: OperatorPrincipal | null | undefined,
  targetResellerId: string
): boolean {
  if (!operator || !targetResellerId) return false;
  if (operator.role === "super_admin") return true;
  return operator.role === "reseller_admin" && operator.resellerId === targetResellerId;
}

export function canManageHousehold(
  operator: OperatorPrincipal | null | undefined,
  household: HouseholdTenantRef
): boolean {
  if (!operator || !household.id) return false;
  if (operator.role === "super_admin") return true;
  if (operator.role === "reseller_admin") {
    return Boolean(operator.resellerId && household.resellerId === operator.resellerId);
  }
  if (operator.role === "household_owner") {
    return Boolean(operator.householdId && household.id === operator.householdId);
  }
  return false;
}

export function canAllocateSeat(state: ResellerSeatState): boolean {
  if (state.status !== "active") return false;
  return state.usedSeats < state.seatQuota;
}

export function normalizeResellerSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
