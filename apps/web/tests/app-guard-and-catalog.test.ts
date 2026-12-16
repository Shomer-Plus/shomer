import { describe, expect, it } from "vitest";
import {
  SERVICES_BY_ID,
  deriveGoogleTabGuard,
  resolveBlockedAndroidPackages,
  resolveCatalogDomains,
} from "@/lib/domain/services-catalog";

describe("ADR-0022 App-Level Package Mapping & Expanded AI/Video/News/Browser Catalog", () => {
  it("resolves Android package names for YouTube, Chrome, AI assistants, and News portals", () => {
    const pkgs = resolveBlockedAndroidPackages({
      level: "family",
      blockedServices: ["youtube", "chrome_browser", "chatgpt_ai", "news_portals"],
    });
    expect(pkgs).toContain("com.google.android.youtube");
    expect(pkgs).toContain("app.revanced.android.youtube");
    expect(pkgs).toContain("com.android.chrome");
    expect(pkgs).toContain("com.mi.globalbrowser");
    expect(pkgs).toContain("com.openai.chatgpt");
    expect(pkgs).toContain("com.google.android.apps.bard");
    expect(pkgs).toContain("com.ynet.ynet");
  });

  it("blocks social, video, AI, and news apps automatically on kosher level", () => {
    const pkgs = resolveBlockedAndroidPackages({ level: "kosher" });
    expect(pkgs).toContain("com.google.android.youtube");
    expect(pkgs).toContain("com.zhiliaoapp.musically");
    expect(pkgs).toContain("com.instagram.android");
    expect(pkgs).toContain("com.openai.chatgpt");
    expect(pkgs).toContain("com.ynet.ynet");
    // ADR-0028: Certificate-pinned Google App is blocked on kosher/strict so searches go through filtered Chrome
    expect(pkgs).toContain("com.google.android.googlequicksearchbox");
    // Browser is only blocked when explicitly toggled via chrome_browser
    expect(pkgs).not.toContain("com.android.chrome");
  });

  it("respects allowKosherTube exception on kosher level", () => {
    const pkgs = resolveBlockedAndroidPackages({ level: "kosher", allowKosherTube: true });
    expect(pkgs).not.toContain("com.google.android.youtube");
  });

  it("blocks Google Play Store, OEM app stores, and 3rd-party stores when hideAppStore is enabled (ADR-0027)", () => {
    const unlocked = resolveBlockedAndroidPackages({ level: "family", hideAppStore: false });
    expect(unlocked).not.toContain("com.android.vending");
    expect(unlocked).not.toContain("com.xiaomi.mipicks");

    const locked = resolveBlockedAndroidPackages({ level: "family", hideAppStore: true });
    expect(locked).toContain("com.android.vending");
    expect(locked).toContain("com.xiaomi.mipicks");
    expect(locked).toContain("com.sec.android.app.samsungapps");
    expect(locked).toContain("org.fdroid.fdroid");
    expect(locked).toContain("com.aurora.store");
  });

  it("derives Google Search Tab Guard flags accurately per level and service", () => {
    expect(deriveGoogleTabGuard({ level: "kosher" })).toEqual({
      blockImages: true,
      blockVideos: true,
      blockNews: true,
      blockAiMode: true,
      blockShopping: true,
      blockAds: true,
    });

    expect(
      deriveGoogleTabGuard({
        level: "family",
        blockGoogleImages: false,
        blockedServices: ["youtube", "chatgpt_ai"],
      })
    ).toEqual({
      blockImages: false,
      blockVideos: true,
      blockNews: false,
      blockAiMode: true,
      blockShopping: false,
      blockAds: true,
    });
  });

  it("covers major AI assistants, video CDNs, and news portals in domain catalog", () => {
    const aiDomains = resolveCatalogDomains({ blockedServices: ["chatgpt_ai"] });
    expect(aiDomains).toContain("gemini.google.com");
    expect(aiDomains).toContain("claude.ai");
    expect(aiDomains).toContain("perplexity.ai");
    expect(aiDomains).toContain("grok.com");
    expect(aiDomains).toContain("deepseek.com");

    const newsDomains = resolveCatalogDomains({ blockedServices: ["news_portals"] });
    expect(newsDomains).toContain("news.google.com");
    expect(newsDomains).toContain("discover.google.com");
    expect(newsDomains).toContain("ynet.co.il");

    expect(SERVICES_BY_ID.youtube.domains).toContain("yt3.googleusercontent.com");
    expect(SERVICES_BY_ID.youtube.domains).toContain("jnn-pa.googleapis.com");
  });
});
