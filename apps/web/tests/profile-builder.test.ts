import { describe, expect, it } from "vitest";
import {
  generateAndroidPolicyJson,
  generateIosMobileConfig,
} from "@/lib/ios-profile-builder";

describe("profile-builder seam", () => {
  const sampleOptions = {
    selectedAppIds: ["whatsapp", "waze", "bit", "leumi"],
    hideAppStore: true,
    blockGoogleImagesAndYoutube: true,
    blockWhatsAppChannels: true,
    lockProfileRemoval: true,
    guardianPin: "482910",
  };

  it("compiles a valid Apple Supervised .mobileconfig XML with Israeli business apps & locks", () => {
    const xml = generateIosMobileConfig(sampleOptions);

    expect(xml).toContain('<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"');
    expect(xml).toContain("<key>allowAppInstallation</key>\n      <false/>");
    expect(xml).toContain("<key>allowSafari</key>\n      <false/>");
    expect(xml).toContain("<string>net.whatsapp.WhatsApp</string>");
    expect(xml).toContain("<string>com.waze.iphone</string>");
    expect(xml).toContain("<string>com.hapoalim.bit</string>");
    expect(xml).toContain("<string>il.co.leumi.Leumi</string>");
    expect(xml).toContain("<string>com.apple.webcontent-filter</string>");
    expect(xml).not.toContain("<string>com.apple.WebContentFilter</string>");
    expect(xml).toContain("<key>DenyListURLs</key>");
    expect(xml).not.toContain("<key>BlackList</key>");
    expect(xml).toContain("<string>https://encrypted-tbn0.gstatic.com</string>");
    expect(xml).toContain("<key>PayloadRemovalDisallowed</key>\n  <true/>");
    expect(xml).toContain("<string>482910</string>");

    // Every PayloadUUID must be a valid RFC 4122 v4 hex UUID
    const uuidMatches = Array.from(
      xml.matchAll(/<key>PayloadUUID<\/key>\s*<string>([^<]+)<\/string>/g)
    ).map((m) => m[1]);
    expect(uuidMatches.length).toBe(5);
    const rfc4122V4 = /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/i;
    for (const uuid of uuidMatches) {
      expect(uuid).toMatch(rfc4122V4);
    }
  });

  it("never emits PayloadRemovalDisallowed=true when guardianPin is empty", () => {
    const xml = generateIosMobileConfig({
      ...sampleOptions,
      lockProfileRemoval: true,
      guardianPin: "",
    });
    expect(xml).toContain("<key>PayloadRemovalDisallowed</key>\n  <false/>");
    expect(xml).not.toContain("com.apple.profileRemovalPassword");
  });

  it("includes customBlocklist in DenyListURLs, subtracts customAllowlist, and emits PermittedURLs", () => {
    const xml = generateIosMobileConfig({
      ...sampleOptions,
      customBlocklist: ["bad-site.com", "..", ".com", "-example.com"],
      customAllowlist: ["youtube.com", "https://www.trusted-school.edu/portal"],
    });

    const denyBlock = xml.split("<key>DenyListURLs</key>")[1]?.split("</array>")[0] ?? "";
    const permitBlock = xml.split("<key>PermittedURLs</key>")[1]?.split("</array>")[0] ?? "";

    expect(denyBlock).toContain("<string>https://bad-site.com</string>");
    expect(denyBlock).not.toContain("<string>https://youtube.com</string>");
    expect(denyBlock).not.toContain("..");
    expect(denyBlock).not.toContain("-example.com");

    expect(permitBlock).toContain("<string>https://youtube.com</string>");
    expect(permitBlock).toContain("<string>https://trusted-school.edu</string>");
  });

  it("routes DNSSettings.ServerURL to per-family /api/doh/<token> and sets ProhibitDisablement when locked/supervised", () => {
    const xmlWithToken = generateIosMobileConfig({
      ...sampleOptions,
      dohToken: "dev_abc123def456",
      dohOrigin: "https://shomer.example.org/",
      supervisedMode: true,
    });
    expect(xmlWithToken).toContain(
      "<string>https://shomer.example.org/api/doh/dev_abc123def456</string>"
    );
    expect(xmlWithToken).not.toContain("https://family.cloudflare-dns.com/dns-query");
    expect(xmlWithToken).toContain("<key>ProhibitDisablement</key>\n        <true/>");

    // Default fallback origin when dohOrigin is omitted
    const xmlDefaultOrigin = generateIosMobileConfig({
      ...sampleOptions,
      lockProfileRemoval: false,
      guardianPin: "",
      dohToken: "tok_family_01",
    });
    expect(xmlDefaultOrigin).toContain(
      "<string>https://shomer-plus.onrender.com/api/doh/tok_family_01</string>"
    );
    expect(xmlDefaultOrigin).not.toContain("<key>ProhibitDisablement</key>");

    // Explicit dohServerUrl override takes precedence
    const xmlExplicit = generateIosMobileConfig({
      ...sampleOptions,
      dohToken: "ignored_token",
      dohServerUrl: "https://dns.custom.example/api/doh/custom-id",
    });
    expect(xmlExplicit).toContain(
      "<string>https://dns.custom.example/api/doh/custom-id</string>"
    );
  });

  it("compiles an Android Device Owner policy JSON with allowed packages & WhatsApp channel block", () => {
    const raw = generateAndroidPolicyJson(sampleOptions);
    const parsed = JSON.parse(raw) as {
      mode: string;
      lock_play_store: boolean;
      block_whatsapp_channels: boolean;
      allowed_packages: string[];
    };

    expect(parsed.mode).toBe("device_owner_kosher");
    expect(parsed.lock_play_store).toBe(true);
    expect(parsed.block_whatsapp_channels).toBe(true);
    expect(parsed.allowed_packages).toEqual([
      "com.whatsapp",
      "com.waze",
      "com.bnhp.payments.paymentsapp",
      "com.leumi.leumiwallet",
    ]);
  });
});
