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
  "a3f9bb5e2c4f877b0d8f45ef1fb9910c48d7a7c65565fd117c9d9c03a43b2657";

/**
 * Android Enterprise `PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM`
 * (URL-safe Base64 without `=` padding of the raw SHA-256 bytes of `shomer-release.apk`).
 */
export const ANDROID_APK_CHECKSUM_BASE64URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_CHECKSUM?.trim() ||
  "o_m7XixPh3sNj0XvH7mRDEjXp8ZVZf0RfJ2cA6Q7Jlc";
