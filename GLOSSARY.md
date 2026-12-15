# Shomer+ Domain Glossary

Shomer+ is a cross-platform content protection and kosher device management SaaS serving individual users, families, and B2B resellers (phone shops and institutions). This glossary defines the canonical terms shared across the control plane, native clients, provisioning tools, and documentation.

## Accounts & Multi-Tenancy

**Household**:
A personal or family customer unit that owns Devices, Protection Profiles, and an optional Subscription. Every end-user belongs to a Household (either Personal or Family mode).
_Avoid_: Account, workspace, customer, organization

**Reseller**:
A B2B partner (such as a phone shop, technician, or school) that provisions and manages multiple Households under wholesale Seats.
_Avoid_: Partner, vendor, dealer, store, agency

**Operator**:
A human user who signs into the control plane, acting as a Household Owner, a Reseller Admin, or a Platform Super-Admin.
_Avoid_: User, admin, member, login

**Seat**:
A billable active Device slot allocated either directly to a Household or wholesale to a Reseller.
_Avoid_: License, slot, quota

## Devices & Enforcement

**Device**:
A physical Windows PC, iPhone/iPad, Android phone, macOS machine, or Linux host enrolled under a Household.
_Avoid_: Endpoint, client, machine, phone

**Enforcement Mode**:
The OS-level authority Shomer+ holds on a Device, which determines what can be blocked and whether the user can tamper with protection: `dns_only`, `supervised_mdm` (iOS), or `device_owner` (Android).
_Avoid_: Protection type, mode, filter level

**Supervised Mode**:
Apple's elevated iOS ownership state (applied once via USB during initial setup) that allows a non-removable MDM profile, app allowlisting, and hiding the App Store and Safari.
_Avoid_: Jailbreak, lock mode, iPhone filter

**Device Owner Mode**:
Android's elevated enterprise ownership state (applied once via USB/QR on a factory-reset device) that blocks uninstallation, hides the Play Store, enforces an app allowlist, and locks Accessibility protections.
_Avoid_: Root, admin mode, kiosk

**Provisioning Session**:
A guided one-time setup flow (by a Reseller technician or a Household Owner via USB/QR) that places a Device into Supervised Mode or Device Owner Mode and binds it to a Household.
_Avoid_: Installation, onboarding, flashing

## Protection & Policy

**Protection Profile**:
A named bundle of filtering rules—such as Strict Kosher Business, Family Safe, or Custom—controlling blocked categories, SafeSearch/no-images rules, allowed apps, and custom allow/deny domains.
_Avoid_: Preset, template, ruleset, tier

**Policy Lock**:
A tamper-resistance mechanism (`none`, `pin`, or `time_delay`) preventing impulsive weakening of a Device's Protection Profile.
_Avoid_: Cooldown, password lock, parent lock

**Anti-Lockout Contract**:
The hard safety invariant requiring every Windows client to verify local DNS resolution before touching OS network settings and to guarantee full DHCP/firewall restoration on disable, crash, uninstall, or Emergency Reset.
_Avoid_: Safe mode, fallback, network fix


## ScheduleRule
Time-based on-device filtering window (e.g., Bedtime, Study Focus, Shabbat & Chag) evaluated offline on the device. Never blocks `SHOMER_ALWAYS_ACCESSIBLE_DOMAINS` or emergency Israeli services.
_Avoid_: Curfew, timer lock

## DeviceOwnerHardening
Hermetic Android `DevicePolicyManager` enforcement suite (0-click `setGlobalPrivateDnsModeSpecifiedHost`, `DISALLOW_CONFIG_PRIVATE_DNS`, `DISALLOW_SAFE_BOOT`, `DISALLOW_ADD_USER`, `DISALLOW_INSTALL_UNKNOWN_SOURCES`, opt-in `DISALLOW_FACTORY_RESET`) with guaranteed clean teardown on authorized Emergency Reset.
_Avoid_: Root lock, MDM hack

## PrivacyBlockStats
Zero-browsing-history aggregate integer counters per blocked category (`adult`, `gambling`, `malware`, `social`, `youtube`, `images`, `custom`). Strictly forbids storing allowed domains, URLs, or search queries.
_Avoid_: Browsing log, activity tracker
