import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  canAllocateSeat,
  canManageHousehold,
  canViewReseller,
  type OperatorPrincipal,
} from "@/lib/domain/tenant-auth";
import { getDbPool } from "@/lib/server/db";
import { createPostgresHouseholdService } from "@/lib/server/household-service";
import { createPostgresResellerService } from "@/lib/server/reseller-service";

describe("Slice 2 — Pure Domain Seam: lib/domain/tenant-auth", () => {
  const superAdmin: OperatorPrincipal = {
    id: "op_super",
    email: "admin@shomer.app",
    role: "super_admin",
    resellerId: null,
    householdId: null,
  };
  const resellerA: OperatorPrincipal = {
    id: "op_res_a",
    email: "shop-a@shomer.app",
    role: "reseller_admin",
    resellerId: "res_a",
    householdId: null,
  };
  const resellerB: OperatorPrincipal = {
    id: "op_res_b",
    email: "shop-b@shomer.app",
    role: "reseller_admin",
    resellerId: "res_b",
    householdId: null,
  };
  const ownerDirect: OperatorPrincipal = {
    id: "op_fam_direct",
    email: "dad@home.app",
    role: "household_owner",
    resellerId: null,
    householdId: "fam_direct",
  };

  it("enforces strict cross-reseller isolation on canViewReseller", () => {
    expect(canViewReseller(superAdmin, "res_a")).toBe(true);
    expect(canViewReseller(resellerA, "res_a")).toBe(true);
    expect(canViewReseller(resellerA, "res_b")).toBe(false);
    expect(canViewReseller(ownerDirect, "res_a")).toBe(false);
  });

  it("prevents a reseller from accessing another reseller's household or a direct B2C household", () => {
    const houseA = { id: "fam_a", resellerId: "res_a" };
    const houseB = { id: "fam_b", resellerId: "res_b" };
    const houseDirect = { id: "fam_direct", resellerId: null };

    expect(canManageHousehold(resellerA, houseA)).toBe(true);
    expect(canManageHousehold(resellerA, houseB)).toBe(false);
    expect(canManageHousehold(resellerA, houseDirect)).toBe(false);

    expect(canManageHousehold(resellerB, houseB)).toBe(true);
    expect(canManageHousehold(resellerB, houseA)).toBe(false);

    expect(canManageHousehold(ownerDirect, houseDirect)).toBe(true);
    expect(canManageHousehold(ownerDirect, houseA)).toBe(false);

    expect(canManageHousehold(superAdmin, houseDirect)).toBe(true);
    expect(canManageHousehold(superAdmin, houseA)).toBe(true);
  });

  it("enforces active status and remaining quota on canAllocateSeat", () => {
    expect(canAllocateSeat({ status: "active", seatQuota: 10, usedSeats: 9 })).toBe(true);
    expect(canAllocateSeat({ status: "active", seatQuota: 10, usedSeats: 10 })).toBe(false);
    expect(canAllocateSeat({ status: "suspended", seatQuota: 10, usedSeats: 0 })).toBe(false);
  });
});

describe("Slice 2 — Service Seam: ResellerService cross-tenant isolation in PostgreSQL", () => {
  const pgUrl = process.env.DATABASE_URL?.trim();

  it.skipIf(!pgUrl)(
    "isolates Reseller A, Reseller B, and direct B2C Households in real PostgreSQL",
    async () => {
      const pool = getDbPool(pgUrl!);
      const resellerSvc = createPostgresResellerService(pool);
      const householdSvc = createPostgresHouseholdService(pool);
      const suffix = crypto.randomBytes(4).toString("hex");

      // Register Reseller A and Reseller B
      const regA = await resellerSvc.registerReseller({
        name: `Shop Alpha ${suffix}`,
        slug: `shop-alpha-${suffix}`,
        contactEmail: `contact-a-${suffix}@shomer.app`,
        adminEmail: `admin-a-${suffix}@shomer.app`,
        adminPassword: "ResellerPassA123!",
        seatQuota: 2,
      });
      const regB = await resellerSvc.registerReseller({
        name: `Shop Beta ${suffix}`,
        slug: `shop-beta-${suffix}`,
        contactEmail: `contact-b-${suffix}@shomer.app`,
        adminEmail: `admin-b-${suffix}@shomer.app`,
        adminPassword: "ResellerPassB123!",
        seatQuota: 5,
      });

      // Create a direct B2C Household (reseller_id = NULL)
      const directFam = await householdSvc.registerFamily(
        `direct-${suffix}@shomer.app`,
        "DirectPass123!",
        "Direct B2C Family"
      );

      // Reseller A creates a managed Household
      const famA = await resellerSvc.createManagedHousehold(regA.operator, {
        email: `cust-a-${suffix}@shomer.app`,
        password: "CustomerPass123!",
        name: "Customer of Shop Alpha",
        accountType: "personal",
      });

      // Reseller B creates a managed Household
      const famB = await resellerSvc.createManagedHousehold(regB.operator, {
        email: `cust-b-${suffix}@shomer.app`,
        password: "CustomerPass123!",
        name: "Customer of Shop Beta",
        accountType: "family",
      });

      // Reseller A sees ONLY famA (never famB, never directFam)
      const summaryA = await resellerSvc.getResellerSummary(regA.operator, regA.reseller.id);
      expect(summaryA.households.map((h) => h.id)).toEqual([famA.id]);
      expect(summaryA.households.map((h) => h.id)).not.toContain(famB.id);
      expect(summaryA.households.map((h) => h.id)).not.toContain(directFam.id);

      // Reseller A trying to read Reseller B's summary MUST be rejected with 403
      await expect(
        resellerSvc.getResellerSummary(regA.operator, regB.reseller.id)
      ).rejects.toMatchObject({
        code: "FORBIDDEN_TENANT",
        status: 403,
      });

      // Login seam works for Operator
      const loggedIn = await resellerSvc.loginOperator(
        `admin-a-${suffix}@shomer.app`,
        "ResellerPassA123!"
      );
      expect(loggedIn?.id).toBe(regA.operator.id);
      expect(loggedIn?.resellerId).toBe(regA.reseller.id);
    }
  );
});
