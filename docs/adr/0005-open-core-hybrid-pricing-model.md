---
status: accepted
---

# Open-Core Hybrid Pricing: Free Community Tier + Accessible Provisioning & SaaS Seats

Shomer+ uses an **Open-Core** business model: the core DNS engine, open-source blocklists, Windows client, and self-hosted control plane remain free and open-source, while the hosted Shomer+ SaaS offers (1) an optional low one-time Provisioning fee for guided/shop setup, (2) an affordable monthly per-Household or per-Seat subscription for managed MDM/sync/updates/support, and (3) wholesale Seat bundles for B2B Resellers.

## Considered Options

- **100% Free forever (donations only):** Maximizes initial goodwill, but cannot sustainably fund Apple Developer/APNs fees, reliable multi-region Postgres/MDM hosting, WhatsApp/OS update maintenance, or real customer support—leading to burnout and abandoned protection (which puts families at risk).
- **High-margin hardware lock-in (₪300+ setup + expensive locked phones):** Profitable per unit, but directly contradicts the mission of making real protection accessible to every family and young person regardless of income.
- **Open-Core Hybrid SaaS + B2B Reseller Wholesale (Chosen):** Keeps basic protection free for anyone who needs it, prices managed protection at a fraction of incumbents (e.g., symbolic one-time setup + low monthly fee), and gives phone shops a healthy margin to champion Shomer+ for iPhones and Androids.

## Consequences

- **Hard grace-period invariant (Never leave a device unprotected on billing failure):** If a Household's card fails or a Subscription lapses, Shomer+ **never** suddenly drops their active filter or exposes a child's device. Instead, the control plane enters a read-only grace state (existing protection stays active, policy edits pause, and the Owner/Reseller is notified).
- **Payment provider seam:** Billing logic sits behind a narrow `BillingProvider` interface (supporting Israeli-friendly gateways like PayPlus/Tranzila/Meshulam or Stripe/LemonSqueezy) so payment vendors can be swapped without touching Household or Seat logic.
