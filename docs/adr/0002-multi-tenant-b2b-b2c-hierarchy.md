---
status: accepted
---

# Multi-Tenant B2B/B2C Hierarchy in a Shared PostgreSQL Schema

We model B2B phone shops/institutions and B2C direct users in one unified hierarchy—`Reseller (optional)` → `Household` → `Device`—inside a single shared PostgreSQL database, using explicit `reseller_id` and `household_id` foreign keys enforced at the data-access seam. A direct B2C Household simply has `reseller_id = NULL`, so every policy, device, and billing capability works identically for both channels.

## Considered Options

- **Separate databases or separate deployments per Reseller:** Strongest physical isolation, but creates operational sprawl, breaks Neon free/low-tier limits, and makes cross-platform updates painful.
- **Keep flat `households` and bolt on "admin tags":** Fast short-term, but cannot cleanly model Reseller wholesale Seats, delegated customer support, white-label branding, or Reseller-initiated Provisioning Sessions without leaking permissions.
- **Shared PostgreSQL with explicit `Reseller → Household → Device` hierarchy (Chosen):** One codebase, one deployment, clean permission boundaries (`Super-Admin` > `Reseller Admin` scoped to their `reseller_id` > `Household Owner` scoped to their `household_id`), and seamless handoff when a shop provisions a phone and transfers daily control to the customer.

## Consequences

- **Strict tenant-scoping invariant:** Every Reseller query and mutation must filter by `reseller_id` derived from the verified Operator session, never from a client-supplied parameter.
- **Customer independence:** A Household provisioned by a Reseller can be transferred to another Reseller or converted to direct B2C (`reseller_id = NULL`) without re-enrolling or wiping their Devices.
- **Role-based Operator model:** Replaces the current 1:1 `household = login` assumption with an `operators` table (while preserving backward-compatible login for existing Households).
