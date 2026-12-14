import { describe, expect, it } from "vitest";
import {
  IOS_WHATSAPP_SANDBOX_DISCLOSURE,
  buildInstallProfileMdmCommand,
} from "@/lib/domain/ios-mdm";
import { generateIosMobileConfig } from "@/lib/ios-profile-builder";
import { createNanoMdmBridge } from "@/lib/server/mdm-bridge";

describe("Slice 5 — iOS Supervised Mode & NanoMDM Bridge (ADR-0003)", () => {
  it("emits a valid Supervised .mobileconfig with non-removable lock, hidden App Store, app allowlist, and Google No-Images", () => {
    const xml = generateIosMobileConfig({
      selectedAppIds: ["whatsapp", "waze", "bit", "bank-leumi"],
      hideAppStore: true,
      blockGoogleImagesAndYoutube: true,
      blockWhatsAppChannels: true,
      lockProfileRemoval: true,
      guardianPin: "482910",
    });

    expect(xml).toContain("<key>PayloadRemovalDisallowed</key>\n  <true/>");
    expect(xml).toContain("<key>allowAppInstallation</key>\n      <false/>");
    expect(xml).toContain("<key>allowListedAppBundleIDs</key>");
    expect(xml).toContain("net.whatsapp.WhatsApp");
    expect(xml).toContain("com.waze.iphone");
    expect(xml).toContain("com.apple.webcontent-filter");
    expect(xml).toContain("https://images.google.com");
    expect(xml).toContain("https://encrypted-tbn0.gstatic.com");
  });

  it("provides transparent bilingual disclosure of Apple's iOS sandbox boundary on WhatsApp Channels", () => {
    expect(IOS_WHATSAPP_SANDBOX_DISCLOSURE.he).toContain("וואטסאפ");
    expect(IOS_WHATSAPP_SANDBOX_DISCLOSURE.en.toLowerCase()).toContain("whatsapp");
    expect(IOS_WHATSAPP_SANDBOX_DISCLOSURE.canHideWhatsAppChannelsTab).toBe(false);
    expect(IOS_WHATSAPP_SANDBOX_DISCLOSURE.canHideAppStoreAndSafari).toBe(true);
  });

  it("builds a valid Apple InstallProfile MDM command plist with base64 payload", () => {
    const plist = buildInstallProfileMdmCommand("<plist>demo</plist>", "cmd_123");
    expect(plist).toContain("<key>RequestType</key>\n    <string>InstallProfile</string>");
    expect(plist).toContain("<key>CommandUUID</key>\n  <string>cmd_123</string>");
    expect(plist).toContain(Buffer.from("<plist>demo</plist>", "utf8").toString("base64"));
  });

  it("gracefully falls back to offline_usb mode when NanoMDM env is not configured", async () => {
    const bridge = createNanoMdmBridge({ baseUrl: "", apiKey: "" });
    expect(bridge.isConfigured()).toBe(false);

    const res = await bridge.pushProfile("UDID-123", "<plist>demo</plist>");
    expect(res).toEqual({
      mode: "offline_usb",
      queued: false,
      reason: "NANOMDM_NOT_CONFIGURED",
    });
  });

  it("enqueues InstallProfile command to NanoMDM with HTTP Basic Auth when configured", async () => {
    const calls: Array<{ url: string; method: string; auth: string; body: string }> = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(input),
        method: init?.method ?? "GET",
        auth: headers.get("authorization") ?? "",
        body: String(init?.body ?? ""),
      });
      return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
    };

    const bridge = createNanoMdmBridge({
      baseUrl: "https://mdm.shomer.local/",
      apiKey: "super-secret-mdm-key",
      fetchImpl: fakeFetch,
    });
    expect(bridge.isConfigured()).toBe(true);

    const res = await bridge.pushProfile("UDID-IPHONE-16", "<plist>supervised</plist>");
    expect(res.mode).toBe("nanomdm_ota");
    expect(res.queued).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://mdm.shomer.local/v1/enqueue/UDID-IPHONE-16");
    expect(calls[0].method).toBe("PUT");
    expect(calls[0].auth).toBe(
      `Basic ${Buffer.from("nanomdm:super-secret-mdm-key").toString("base64")}`
    );
    expect(calls[0].body).toContain("<string>InstallProfile</string>");
  });
});
