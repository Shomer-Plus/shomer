export const WINDOWS_INSTALLER_URL =
  process.env.NEXT_PUBLIC_WINDOWS_INSTALLER_URL?.trim() ||
  "https://github.com/Shomer-Plus/shomer/releases/latest/download/ShomerSetup.exe";

export const WINDOWS_RESET_SCRIPT_URL = "/downloads/Reset-ShomerNetwork.ps1";

export const ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
  "https://github.com/Shomer-Plus/shomer/releases/latest/download/shomer-release.apk";

/**
 * Standard lowercase hex SHA-256 of the published `shomer-release.apk` GitHub Release asset.
 */
export const ANDROID_APK_SHA256_HEX =
  "9492199a5fc8c923fec153a88ad704bc8d29abd810d7eead3ceae5a4332dab1c";

/**
 * Android Enterprise `PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM`
 * (URL-safe Base64 without `=` padding of the raw SHA-256 bytes of `shomer-release.apk`).
 */
export const ANDROID_APK_CHECKSUM_BASE64URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_CHECKSUM?.trim() ||
  "lJIZml_IySP-wVOoitcEvI0pq9gQ1-6tPOrlpDMtqxw";
