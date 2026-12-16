import { describe, expect, it } from "vitest";
import {
  ANDROID_RELEASE_MANIFEST,
  evaluateClientUpdate,
} from "../lib/domain/app-updates";

describe("Progressive & Mandatory App Updates Manifest (ADR-0019)", () => {
  it("exposes valid Android release manifest metadata with HTTPS APK URLs", () => {
    expect(ANDROID_RELEASE_MANIFEST.latestVersionCode).toBeGreaterThanOrEqual(
      ANDROID_RELEASE_MANIFEST.minRequiredVersionCode
    );
    expect(ANDROID_RELEASE_MANIFEST.standardApkUrl).toMatch(/^https:\/\//);
    expect(ANDROID_RELEASE_MANIFEST.enterpriseApkUrl).toMatch(/^https:\/\//);
    expect(ANDROID_RELEASE_MANIFEST.releaseNotesHe.length).toBeGreaterThan(10);
    expect(ANDROID_RELEASE_MANIFEST.releaseNotesEn.length).toBeGreaterThan(10);
  });

  it("returns up_to_date when current versionCode >= latestVersionCode", () => {
    expect(evaluateClientUpdate(ANDROID_RELEASE_MANIFEST.latestVersionCode).status).toBe(
      "up_to_date"
    );
    expect(evaluateClientUpdate(ANDROID_RELEASE_MANIFEST.latestVersionCode + 5).status).toBe(
      "up_to_date"
    );
  });

  it("returns optional_update when minRequired <= current < latest", () => {
    const manifest = {
      ...ANDROID_RELEASE_MANIFEST,
      minRequiredVersionCode: 10,
      latestVersionCode: 12,
    };
    expect(evaluateClientUpdate(10, manifest).status).toBe("optional_update");
    expect(evaluateClientUpdate(11, manifest).status).toBe("optional_update");
  });

  it("returns mandatory_update when current < minRequiredVersionCode", () => {
    const manifest = {
      ...ANDROID_RELEASE_MANIFEST,
      minRequiredVersionCode: 10,
      latestVersionCode: 12,
    };
    expect(evaluateClientUpdate(9, manifest).status).toBe("mandatory_update");
    expect(evaluateClientUpdate(0, manifest).status).toBe("mandatory_update");
    expect(evaluateClientUpdate(Number.NaN, manifest).status).toBe("mandatory_update");
  });
});
