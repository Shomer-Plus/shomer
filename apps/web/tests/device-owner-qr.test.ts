import { describe, expect, it } from "vitest";
import {
  SHOMER_ADMIN_COMPONENT_NAME,
  buildAndroidDeviceOwnerQrPayload,
  serializeAndroidDeviceOwnerQr,
} from "../lib/domain/device-owner-qr";

describe("Android Device Owner Zero-Touch QR Domain", () => {
  it("builds a valid Android Enterprise provisioning QR payload", () => {
    const payload = buildAndroidDeviceOwnerQrPayload(
      "https://github.com/Shomer-Plus/shomer/releases/latest/download/shomer-release.apk",
      "834cBtDxbTZTzHk7dHJTiDx8L0fxdlxIiyJQxEheb04"
    );

    expect(
      payload["android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME"]
    ).toBe(SHOMER_ADMIN_COMPONENT_NAME);
    expect(
      payload["android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION"]
    ).toBe(
      "https://github.com/Shomer-Plus/shomer/releases/latest/download/shomer-release.apk"
    );
    expect(
      payload["android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM"]
    ).toBe("834cBtDxbTZTzHk7dHJTiDx8L0fxdlxIiyJQxEheb04");
    expect(
      payload["android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED"]
    ).toBe(true);
  });

  it("serializes cleanly to valid JSON string for QRCode rendering", () => {
    const raw = serializeAndroidDeviceOwnerQr(
      "https://example.com/shomer.apk",
      "abc123"
    );
    const parsed = JSON.parse(raw);
    expect(
      parsed["android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME"]
    ).toBe(SHOMER_ADMIN_COMPONENT_NAME);
  });
});
