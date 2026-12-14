/**
 * Pure Domain Module: Android Enterprise Device Owner QR Provisioner & ChannelGuard Selectors
 * (Slice 4 / Issue #5 / ADR-0004).
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export const ANDROID_PACKAGE_ID = "org.shomer.protection";
export const ANDROID_DEVICE_ADMIN_COMPONENT =
  "org.shomer.protection/org.shomer.android.ShomerAdminReceiver";

export interface ChannelGuardSelectorBundle {
  version: number;
  blockedPackages: string[];
  blockedLabels: string[];
}

export const DEFAULT_WHATSAPP_CHANNEL_SELECTORS: ChannelGuardSelectorBundle = {
  version: 1,
  blockedPackages: ["com.whatsapp", "com.whatsapp.w4b"],
  blockedLabels: [
    "Channels",
    "Find channels",
    "Updates",
    "ערוצים",
    "חיפוש ערוצים",
    "עדכונים",
  ],
};

export interface AndroidDeviceOwnerQrInput {
  apkDownloadUrl: string;
  apkChecksumSha256: string;
  serverUrl: string;
  provisioningToken: string;
  wifiSsid?: string;
  wifiPassword?: string;
}

export interface AndroidEnterpriseQrPayload {
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": string;
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": string;
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM": string;
  "android.app.extra.PROVISIONING_SKIP_ENCRYPTION": boolean;
  "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": boolean;
  "android.app.extra.PROVISIONING_WIFI_SSID"?: string;
  "android.app.extra.PROVISIONING_WIFI_PASSWORD"?: string;
  "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
    server_url: string;
    provisioning_token: string;
  };
}

export function buildAndroidDeviceOwnerQrPayload(
  input: AndroidDeviceOwnerQrInput
): AndroidEnterpriseQrPayload {
  const payload: AndroidEnterpriseQrPayload = {
    "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": ANDROID_DEVICE_ADMIN_COMPONENT,
    "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION":
      input.apkDownloadUrl.trim(),
    "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM": input.apkChecksumSha256.trim(),
    "android.app.extra.PROVISIONING_SKIP_ENCRYPTION": false,
    "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": true,
    "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
      server_url: input.serverUrl.trim().replace(/\/+$/, ""),
      provisioning_token: input.provisioningToken.trim(),
    },
  };

  if (input.wifiSsid?.trim()) {
    payload["android.app.extra.PROVISIONING_WIFI_SSID"] = input.wifiSsid.trim();
    if (input.wifiPassword) {
      payload["android.app.extra.PROVISIONING_WIFI_PASSWORD"] = input.wifiPassword;
    }
  }

  return payload;
}

export function buildAndroidAdbDeviceOwnerCommand(): string {
  return `adb shell dpm set-device-owner ${ANDROID_DEVICE_ADMIN_COMPONENT}`;
}
