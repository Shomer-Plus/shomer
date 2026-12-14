---
status: accepted
---

# Android Kosher Business Phone via Device Owner Mode and Channel Guard

For Android Devices requiring tamper-proof "Kosher Business Phone" protection (hiding the Play Store, allowing only approved business apps like WhatsApp, Waze, and Banks, blocking uninstallation, and blocking WhatsApp Channels), Shomer+ uses **Android Device Owner Mode** (`dpm set-device-owner`) combined with our on-device VPN/DNS engine and `ChannelGuardService` Accessibility guard. Standard user-installed APK mode remains available for basic, removable protection.

## Considered Options

- **Standard user-installed APK with Local VPN only:** Zero setup friction, works without factory reset, but any user can disable the VPN or uninstall Shomer in two taps, and Android will not allow hiding the Play Store or locking Accessibility permissions.
- **Custom Android ROM / LineageOS fork:** Complete OS control, but requires unlocked bootloaders, breaks Google SafetyNet / Play Integrity (killing Israeli banking apps, Bit, and Google Wallet), and requires per-device maintenance for every Samsung/Pixel model.
- **Android Enterprise Device Owner Mode + `ChannelGuardService` (Chosen):** Uses official Android Enterprise APIs (`DevicePolicyManager`), preserves Play Integrity so all banking apps work, hides the Play Store, enforces an exact app allowlist (`setApplicationHidden`), blocks uninstallation (`setUninstallBlocked`), and locks `ChannelGuardService` so WhatsApp Channels/Updates are blocked while chats and calls work normally.

## Consequences

- **Clean-device setup requirement:** Android only allows setting a Device Owner on a fresh or factory-reset device (before adding a Google account), via QR code provisioning or a 1-click USB Provisioner (`adb shell dpm set-device-owner`). This matches how phone shops and families set up protected phones today.
- **WhatsApp UI updates require maintenance:** `ChannelGuardService` relies on Android Accessibility node inspection to block the WhatsApp Channels/Updates tab while preserving Chats and Calls. WhatsApp UI changes can occasionally alter node IDs, so `ChannelGuardService` rules must be remotely updatable from the control plane without forcing an APK reinstall.
- **Zero-markup hardware freedom:** Users can buy any standard Samsung/Android phone anywhere (e.g., Eilat at retail price) and provision it in 5 minutes via a Shomer Reseller or at home, eliminating the ₪1,000+ "kosher phone" hardware markup.
