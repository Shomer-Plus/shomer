/**
 * Pure Domain Module: Android Zero-Touch Device Owner Provisioning QR Payload.
 *
 * Generates the official Android Enterprise DPC QR JSON used when tapping 6 times
 * on a fresh/factory-reset Android Welcome screen — installing Shomer+ silently as
 * Device Owner with automatic CA trust, system-level store hiding, and anti-uninstall.
 *
 * Strictly pure: zero Next.js, React, database, or server-runtime imports.
 */

export const SHOMER_ADMIN_COMPONENT_NAME =
  "org.shomer.protection/org.shomer.android.ShomerAdminReceiver";

export interface AndroidDeviceOwnerQrPayload {
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": string;
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": string;
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM": string;
  "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": boolean;
  "android.app.extra.PROVISIONING_SKIP_ENCRYPTION": boolean;
}

export function buildAndroidDeviceOwnerQrPayload(
  apkDownloadUrl: string,
  packageChecksumBase64Url: string
): AndroidDeviceOwnerQrPayload {
  return {
    "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME":
      SHOMER_ADMIN_COMPONENT_NAME,
    "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION":
      apkDownloadUrl.trim(),
    "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM":
      packageChecksumBase64Url.trim(),
    "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": true,
    "android.app.extra.PROVISIONING_SKIP_ENCRYPTION": true,
  };
}

export function serializeAndroidDeviceOwnerQr(
  apkDownloadUrl: string,
  packageChecksumBase64Url: string
): string {
  return JSON.stringify(
    buildAndroidDeviceOwnerQrPayload(apkDownloadUrl, packageChecksumBase64Url)
  );
}
