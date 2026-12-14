# Shomer+ B2B/B2C SaaS — Product & Technical Specification

> Follows Matt Pocock's `to-spec` discipline. Uses canonical vocabulary from [`GLOSSARY.md`](../../GLOSSARY.md) and conforms to accepted ADRs [`0001`–`0007`](../adr/).

---

## 1. Problem Statement

Families, religious business users, and young adults who want real protection on their phones and computers face a broken market:

1. **Predatory hardware markup & lock-in:** Shops sell "kosher" smartphones for ₪3,600+ (when the same phone retails for ₪2,200) or charge ₪300+ just to install basic filtering on an external phone—pricing out families and young people who need protection most.
2. **No real iPhone protection:** Millions of religious users in Israel and the US strongly prefer iPhones over Android, yet almost no accessible, reliable Supervised/MDM iPhone protection exists. Standard VPN apps or removable profiles can be deleted in 10 seconds in a moment of weakness.
3. **Half-baked "business phone" filtering:** A kosher business user needs **WhatsApp without Channels**, minimal **Google Search without images/videos**, **Waze**, **Banks/Bit**, and **zero** TikTok, Instagram, or standard YouTube (optionally allowing KosherTube). Today's DIY filters either break banking apps or leave obvious loopholes (like Play Store/App Store re-installs or WhatsApp Channels).
4. **No sustainable B2B Reseller channel:** Phone shops, community technicians, and schools want to offer affordable protection on any phone a customer brings in—and earn a fair setup/service fee—without building their own MDM infrastructure.

---

## 2. Solution

Evolve Shomer+ from a single-household control plane into an **Open-Core B2B/B2C Content Protection SaaS** built around four pillars:

1. **Kosher Business & Family Protection Profiles:** One-click, opinionated Protection Profiles (`Kosher Business`, `Family Safe`, `Strict Kids`, `Custom`) that enforce domain/category blocking, Google No-Images/SafeSearch, curated app allowlists (WhatsApp, Waze, Israeli/US Banks, Bit, KosherTube), and WhatsApp Channels blocking (on Android Device Owner).
2. **Multi-Tenant B2B/B2C Hierarchy:** Unified `Reseller → Household → Device` model in shared PostgreSQL (`ADR-0002`), giving phone shops and technicians a dedicated **Reseller Portal** to provision customer phones in minutes and hand daily control to the Household Owner.
3. **True Tamper-Proof Mobile Enforcement:**
   - **Android Device Owner Mode** (`ADR-0004`): 1-click USB/QR Provisioning Session that hides Play Store, blocks uninstall, enforces the app allowlist, preserves Play Integrity (so banking apps work), and locks `ChannelGuardService` to block WhatsApp Channels.
   - **iOS Supervised Mode + NanoMDM** (`ADR-0003`): Guided USB Supervised Provisioning Session + self-hosted NanoMDM bridge for non-removable profiles, hidden App Store/Safari, app allowlisting, and DoH/WebContent filtering—with transparent UX stating the Apple sandbox boundary on WhatsApp's internal Channels tab.
4. **Accessible Open-Core Hybrid Pricing (`ADR-0005`):** Free community DNS tier + nominal one-time Provisioning fee + affordable monthly subscription + wholesale Reseller Seats—with a hard **Never-Drop-Protection** grace-period invariant on billing failures.

---

## 3. User Stories

### A. Kosher Business User (B2C & B2B End-User)
1. As a kosher business user, I can select the **Kosher Business** Protection Profile with one click so my phone immediately allows WhatsApp, Waze, Banks, and Bit while blocking TikTok, Instagram, YouTube, and adult/social sites.
2. As a kosher business user, I want Google Search to work for minimal business lookups **without showing image search results or video thumbnails** (`no-images` mode).
3. As an Android Device Owner user, I want **WhatsApp Channels and Updates** blocked automatically by `ChannelGuardService` while my 1:1 chats, group chats, voice notes, and calls work without interruption.
4. As an Android Device Owner user, I cannot uninstall Shomer+ or open the Play Store to install TikTok/Instagram in a moment of weakness, while my Israeli banking apps and Bit continue passing Play Integrity.
5. As a user who wants safe video content, I can optionally allow **KosherTube** without unblocking standard YouTube.
6. As a user who bought a phone at retail price (e.g., Eilat), I can enroll it into Shomer+ myself or at any partner shop without buying an overpriced pre-flashed phone.

### B. iPhone User / Parent (Supervised Mode + MDM)
7. As an iPhone user or parent, I can clearly see the difference between **Standard Free Profile** (removable in Settings) and **Supervised Protected iPhone** (non-removable, App Store hidden, app allowlist enforced) before installing.
8. As an iPhone user or parent, I see an honest, transparent notice explaining that Apple's iOS sandbox blocks third-party apps from hiding WhatsApp's internal Channels tab, while confirming that App Store, Safari, TikTok, Instagram, YouTube, and Google Images *are* strictly locked down.
9. As an iPhone owner in Supervised Mode, once my iPhone is paired via a Provisioning Session, policy updates from the web dashboard (e.g., adding a new banking app to the allowlist or blocking a domain) sync cleanly without wiping the phone.
10. As a Household Owner with a `time_delay` Policy Lock (e.g., 24 hours), neither I nor my child can weaken the Protection Profile, delete the Device, or approve a domain bypass until the cooldown expires.

### C. B2B Reseller (Phone Shop / Technician / School)
11. As a Reseller Admin, I can sign into a dedicated **Reseller Portal** scoped strictly to my own Households and wholesale Seats—never seeing another Reseller's customers.
12. As a Reseller Admin, I can start a **Provisioning Session** for a walk-in customer: create their Household, select their Protection Profile (e.g., `Kosher Business`), generate an Android QR/USB command or iOS Supervised `.mobileconfig` + MDM enrollment token, and verify live device check-in before handing the phone back.
13. As a Reseller Admin, I can hand off a provisioned Household to the customer (sending them their Household Owner invite/credentials) while optionally retaining delegated support access if the customer consents.
14. As a Reseller Admin, I can see my active Seats vs. remaining wholesale Seat balance and purchase additional Seat packs.
15. As a Household Owner provisioned by a Reseller, I can detach from my Reseller and switch to direct B2C billing at any time without wiping or re-enrolling my Devices.

### D. Windows & Cross-Platform Safety
16. As a Windows user, installing or enabling Shomer+ obeys the **Anti-Lockout Contract**: if port 53 cannot bind and answer a live self-query, OS DNS settings are never modified.
17. As a Windows user, disabling, uninstalling, or clicking **Emergency Network Reset** restores full IPv4/IPv6 DHCP DNS and removes all `Shomer-*` firewall rules within seconds.

### E. Billing & Sustainability
18. As a B2C Household Owner, I can use the Free Community DNS tier indefinitely at ₪0, or upgrade to Managed Protection (nominal one-time setup + low monthly fee) for Supervised/Device Owner sync and priority support.
19. As a Household Owner whose credit card expires or fails renewal, my Devices **remain 100% protected** under their active Protection Profile during the grace period; only policy edits pause until billing is resolved.
20. As a Platform Super-Admin, I can onboard new Resellers, allocate wholesale Seat grants, inspect platform-wide health metrics, and remotely update `ChannelGuardService` WhatsApp UI selectors without forcing an APK rebuild.

---

## 4. Implementation Decisions

### 4.1 Layered Domain Architecture (`ADR-0007`)
- **`apps/web/lib/domain/` (Pure Domain):** Zero framework/DB imports. Owns:
  - `protection-profiles.ts` — Canonical preset definitions (`kosher_business`, `family_safe`, `strict_kids`, `custom`), curated app allowlists (Android package IDs + iOS bundle IDs for WhatsApp, Waze, Israeli/US Banks, Bit, KosherTube), and Google No-Images domain/CNAME rules.
  - `tenant-auth.ts` — Pure RBAC authorization checks (`canManageHousehold`, `canProvisionDevice`, `canViewReseller`) mapping Operator role (`super_admin`, `reseller_admin`, `household_owner`) + tenant IDs to allow/deny decisions.
  - `seat-billing.ts` — Pure Seat math, grace-period state machine (`active → past_due_grace → read_only_protected`, explicitly forbidding transition to `unprotected`), and wholesale Seat allocation invariants.
- **`apps/web/lib/server/` (Persistence & Adapters):** All parameterized PostgreSQL SQL (`ADR-0006`) behind narrow service interfaces, plus pluggable adapters:
  - `ResellerService` (CRUD Resellers, create Provisioning Sessions, scoped Household listing, Customer handoff).
  - `MdmBridgeAdapter` (connects Shomer+ policy state to NanoMDM HTTP API + generates Supervised `.mobileconfig` payloads with `allowListedAppBundleIDs` and `PayloadRemovalDisallowed`).
  - `BillingProvider` interface (starts with a `ManualInvoiceAdapter` / `InMemoryTestAdapter` at `$0`, ready to plug in PayPlus/Tranzila/Stripe later without touching domain logic).
- **`apps/web/app/api/` (HTTP Transport):** Validates payloads, enforces session & rate limits, calls service seams only (ESLint blocks importing `pg` or DB adapters).
- **`apps/web/components/` (UI):** Strictly presentation; ESLint blocks importing server runtime modules.

### 4.2 PostgreSQL Schema Additions (Idempotent, `DATABASE_URL` Portable)
New tables added alongside existing `households`, `devices`, `sessions`, `unblock_requests`:
- `resellers` (`id`, `name`, `slug`, `contact_email`, `seat_quota`, `status`, `created_at`)
- `operators` (`id`, `email`, `password_hash`, `role` [`super_admin` | `reseller_admin` | `household_owner`], `reseller_id`, `household_id`, `created_at`) — existing `households` rows remain seamlessly compatible.
- `provisioning_sessions` (`id`, `reseller_id`, `household_id`, `platform` [`ios_supervised` | `android_device_owner` | `windows`], `enforcement_mode`, `profile_preset`, `token_hash`, `status` [`pending` | `enrolled` | `expired`], `expires_at`, `created_at`)
- `subscriptions` (`id`, `owner_type` [`household` | `reseller`], `owner_id`, `plan_code`, `seat_limit`, `status` [`free` | `active` | `past_due_grace` | `read_only_protected`], `grace_until`, `provider_ref`, `updated_at`)
- `households.reseller_id` (nullable FK to `resellers.id` — `NULL` for direct B2C)
- `devices.enforcement_mode` (`dns_only` | `supervised_mdm` | `device_owner`), `devices.mdm_udid` (nullable), `devices.app_allowlist_json` (JSONB)

### 4.3 Mobile Enforcement Specifics
- **Android (`mobile/android/`):**
  - Fix Gradle/AndroidX CI build first so every PR produces a verified release APK.
  - Add `ShomerDeviceAdminReceiver` (`DevicePolicyManager`) supporting `dpm set-device-owner` (hiding Play Store, blocking uninstall, applying `app_allowlist_json`).
  - Make `ChannelGuardService` consume remotely synced WhatsApp selector rules from `/api/devices/[id]/policy` so UI changes in WhatsApp don't require an APK rebuild.
  - Provide a 1-click **Android Device Owner QR Generator** in the Reseller/Household Provisioning UI.
- **iOS (`apps/web/lib/ios-profile-builder.ts` + `infra/nanomdm/`):**
  - Extend `ios-profile-builder.ts` to emit **Supervised Mode** payloads (`allowAppInstallation: false`, `allowSafari: false` optional, `allowListedAppBundleIDs`, `PayloadRemovalDisallowed: true`, Google No-Images WebContentFilter rules).
  - Bridge NanoMDM enrollment & command queue behind `MdmBridgeAdapter` (works in offline USB Supervised mode immediately; OTA push activates when APNs cert is configured).

---

## 5. Testing Decisions (Matt Pocock TDD Seams)

All new code is built via **vertical-slice Red → Green TDD** at pre-agreed public seams. No internal mocks, no tautological assertions, and all DB tests run against real Docker PostgreSQL (`localhost:5439`).

| Seam | What It Catches | What It Misses |
|---|---|---|
| **Pure Domain Modules (`lib/domain/*`)** | Protection Profile preset resolution (Google No-Images, app allowlists), RBAC cross-tenant isolation bugs, Seat math, and the Never-Drop-Protection grace state machine. | SQL syntax errors, HTTP auth cookie parsing. |
| **Persistence & Service Seams (`lib/server/*` against Docker Postgres)** | Real SQL constraints, transactional `FOR UPDATE` locking, cross-reseller data leaks, Provisioning Session expiry/consumption, and idempotent migrations. | UI rendering, browser cookie behavior. |
| **HTTP Route Handlers (`app/api/*`)** | Status codes, rate limits, `time_delay` Policy Lock enforcement across all mutating endpoints, and role-based 403 rejection. | Real iOS/Android OS enforcement. |
| **Profile & Payload Builders (`ios-profile-builder`, `macos-profile-builder`, Android QR payload)** | Valid Apple plist XML structure (`com.apple.webcontent-filter`, `allowListedAppBundleIDs`, `PayloadRemovalDisallowed`) and Android Enterprise QR JSON schema. | Apple APNs transport (requires real Apple cert + physical iPhone). |
| **CI Quality Gates (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, Gradle APK build)** | Type regressions, ESLint domain-boundary violations, broken builds, and broken Android APK compilation. | Live visual UX polish (covered separately by Playwright/browser checks). |

---

## 6. Out of Scope (Explicitly Deferred)

- **Custom Android ROM / LineageOS builds** — breaks Play Integrity and Israeli banking apps (`ADR-0004`).
- **Centralized Cloud VPN / HTTPS MITM Root CA** — violates bandwidth cost, privacy, and banking cert-pinning invariants (`ADR-0001`).
- **Hiding WhatsApp's internal Channels tab on iOS** — impossible under Apple's iOS sandbox without jailbreaking (`ADR-0003`).
- **Live payment gateway settlement (PayPlus/Tranzila/Stripe API keys)** — abstracted behind `BillingProvider` seam; live merchant onboarding happens after the core B2B/B2C slices are proven.
- **Purchasing the Apple Developer `$99/yr` APNs certificate** — deferred until the user is ready to flip OTA iOS MDM live; USB Supervised Mode works immediately at `$0`.
