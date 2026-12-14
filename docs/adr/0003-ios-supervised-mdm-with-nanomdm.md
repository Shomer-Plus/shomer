---
status: accepted
---

# iOS Protection via Apple Supervised Mode and Self-Hosted NanoMDM

To deliver a truly protected iPhone ("Kosher iPhone") that cannot be bypassed by deleting a profile or reinstalling blocked apps, Shomer+ uses **Apple Supervised Mode** (applied once via USB during a Provisioning Session) paired with a self-hosted **NanoMDM** server bridged to the Shomer+ control plane. Standard non-supervised `.mobileconfig` files remain available as a free, self-serve B2C tier with clear warnings that the user can remove them in Settings.

## Considered Options

- **App Store VPN / Screen Time (`FamilyControls`) App only:** Easy to distribute, no USB step, but Apple's Screen Time API is notoriously buggy, subject to strict App Store review rejections for third-party religious filters, and cannot truly lock down Safari/App Store/app-allowlists at the level religious business users demand.
- **Paid third-party MDM SaaS (SimpleMDM, Kandji, Jamf):** Zero MDM maintenance, but costs `$4–$8/device/month` wholesale—destroying our mission to undercut the market with an accessible price.
- **Supervised Mode + Self-Hosted NanoMDM (Chosen):** `$0/device` marginal MDM cost, full Apple payload support (`PayloadRemovalDisallowed`, `allowListedAppBundleIDs`, `allowAppInstallation = false`, `com.apple.webcontent-filter`, encrypted DoH DNS), and full ownership of the customer experience.

## Consequences

- **Hard Apple prerequisite ($99/year):** Pushing live MDM commands over the air requires an Apple Developer Program account (`$99/yr`) and an Apple Push Notification service (APNs) MDM Push Certificate. Until that certificate is provisioned, Supervised `.mobileconfig` profiles can still be installed via USB (offline/static Supervised mode), and NanoMDM OTA sync activates the moment the cert is uploaded.
- **One-time USB Provisioning required:** Turning on Supervised Mode requires connecting the iPhone to a Mac (Apple Configurator) or a Windows/Linux Shomer Provisioner station (`pymobiledevice3`) once—making this an ideal B2B Reseller shop service (and a guided home flow for tech-savvy users).
- **Honest iOS Sandbox Boundary (WhatsApp Channels):** Apple strictly isolates third-party app internals. On iOS, MDM **can** hide the App Store, block TikTok/Instagram/YouTube, enforce an exact app allowlist (WhatsApp, Waze, Banks), and block Google Images/websites—but it **cannot** surgically remove the Channels tab *inside* WhatsApp. We must state this transparently in the UI and sales flow, and rely on DNS-level blocking of WhatsApp channel media endpoints where possible without breaking chats.
