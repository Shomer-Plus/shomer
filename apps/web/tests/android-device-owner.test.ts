import { describe, expect, it } from "vitest";
import {
  ANDROID_DEVICE_ADMIN_COMPONENT,
  DEFAULT_WHATSAPP_CHANNEL_SELECTORS,
  buildAndroidAdbDeviceOwnerCommand,
  buildAndroidDeviceOwnerQrPayload,
} from "@/lib/domain/android-provisioning";

describe("Slice 4 — Pure Domain Seam: lib/domain/android-provisioning (ADR-0004)", () => {
  it("builds a valid Android Enterprise Device Owner QR JSON payload with admin extras", () => {
    const payload = buildAndroidDeviceOwnerQrPayload({
      apkDownloadUrl: "https://github.com/Shomer-Plus/shomer/releases/latest/download/shomer-release.apk",
      apkChecksumSha256: "abc123checksum",
      serverUrl: "https://shomer-plus.onrender.com",
      provisioningToken: "shmr_prov_test_token_123",
    });

    expect(payload["android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME"]).toBe(
      ANDROID_DEVICE_ADMIN_COMPONENT
    );
    expect(payload["android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION"]).toBe(
      "https://github.com/Shomer-Plus/shomer/releases/latest/download/shomer-release.apk"
    );
    expect(payload["android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM"]).toBe(
      "abc123checksum"
    );
    expect(payload["android.app.extra.PROVISIONING_SKIP_ENCRYPTION"]).toBe(false);
    expect(payload["android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED"]).toBe(true);
    expect(payload["android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE"]).toEqual({
      server_url: "https://shomer-plus.onrender.com",
      provisioning_token: "shmr_prov_test_token_123",
    });
  });

  it("includes Wi-Fi credentials in QR payload only when wifiSsid is provided", () => {
    const withWifi = buildAndroidDeviceOwnerQrPayload({
      apkDownloadUrl: "https://example.com/shomer.apk",
      apkChecksumSha256: "sha256sum",
      serverUrl: "https://shomer-plus.onrender.com",
      provisioningToken: "shmr_prov_wifi",
      wifiSsid: "ShopWiFi",
      wifiPassword: "ShopPassword",
    });

    expect(withWifi["android.app.extra.PROVISIONING_WIFI_SSID"]).toBe("ShopWiFi");
    expect(withWifi["android.app.extra.PROVISIONING_WIFI_PASSWORD"]).toBe("ShopPassword");
  });

  it("emits the canonical ADB Device Owner command and Hebrew/English WhatsApp Channels selectors", () => {
    expect(buildAndroidAdbDeviceOwnerCommand()).toBe(
      `adb shell dpm set-device-owner ${ANDROID_DEVICE_ADMIN_COMPONENT}`
    );
    expect(DEFAULT_WHATSAPP_CHANNEL_SELECTORS.blockedLabels).toEqual(
      expect.arrayContaining(["Channels", "Updates", "ערוצים", "עדכונים"])
    );
    expect(DEFAULT_WHATSAPP_CHANNEL_SELECTORS.blockedPackages).toEqual(
      expect.arrayContaining(["com.whatsapp", "com.whatsapp.w4b"])
    );
  });
});
