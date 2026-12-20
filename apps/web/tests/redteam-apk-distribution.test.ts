import { describe, expect, it } from "vitest";
import { ANDROID_RELEASE_MANIFEST } from "@/lib/domain/app-updates";
import { resolveBlockedAndroidPackages } from "@/lib/domain/services-catalog";

describe("Red-Team Regression: Full Enterprise APK Distribution & TikTok/Instagram Sync", () => {
  it("never traps Android users on stripped shomer-standard.apk in release manifest", () => {
    expect(ANDROID_RELEASE_MANIFEST.standardApkUrl).toMatch(/\/shomer-release\.apk$/);
    expect(ANDROID_RELEASE_MANIFEST.enterpriseApkUrl).toMatch(/\/shomer-release\.apk$/);
  });

  it("emits TikTok & Instagram Android packages when explicitly blocked on family level", () => {
    const pkgs = resolveBlockedAndroidPackages({
      level: "family",
      blockedServices: ["tiktok", "instagram"],
    });
    expect(pkgs).toContain("com.zhiliaoapp.musically");
    expect(pkgs).toContain("com.ss.android.ugc.trill");
    expect(pkgs).toContain("com.instagram.android");
    expect(pkgs).toContain("com.instagram.lite");
  });
});
