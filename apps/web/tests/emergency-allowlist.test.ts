import { describe, expect, it } from "vitest";
import {
  SHOMER_ALWAYS_ACCESSIBLE_DOMAINS,
  enforceShomerCriticalAllowlist,
  isShomerCriticalDomain,
} from "../lib/domain/emergency-allowlist";
import { generateIosMobileConfig } from "../lib/ios-profile-builder";
import { generateMacOsMobileConfig } from "../lib/macos-profile-builder";
import { generateLinuxSetupScript } from "../lib/linux-script-builder";

describe("Always-Accessible Shomer+ Emergency Allowlist (Anti-Lockout)", () => {
  it("recognizes Shomer+ control-plane domains in any URL or subdomain form", () => {
    expect(isShomerCriticalDomain("shomer-plus.onrender.com")).toBe(true);
    expect(isShomerCriticalDomain("https://shomer-plus.onrender.com/dashboard")).toBe(true);
    expect(isShomerCriticalDomain("shomer.app")).toBe(true);
    expect(isShomerCriticalDomain("api.shomer.app")).toBe(true);
    expect(isShomerCriticalDomain("tiktok.com")).toBe(false);
  });

  it("strips Shomer+ domains if someone tries to add them to customBlocklist and always preserves them in allowlist", () => {
    const result = enforceShomerCriticalAllowlist(
      ["tiktok.com", "shomer-plus.onrender.com", "https://shomer.app"],
      ["wikipedia.org"]
    );
    expect(result.customBlocklist).toEqual(["tiktok.com"]);
    for (const critical of SHOMER_ALWAYS_ACCESSIBLE_DOMAINS) {
      expect(result.customAllowlist).toContain(critical);
    }
    expect(result.customAllowlist).toContain("wikipedia.org");
  });

  it("guarantees iOS, macOS, and Linux profiles never block Shomer+ domains", () => {
    const iosXml = generateIosMobileConfig({
      selectedAppIds: ["whatsapp"],
      hideAppStore: true,
      blockGoogleImagesAndYoutube: true,
      blockWhatsAppChannels: true,
      lockProfileRemoval: false,
      guardianPin: "",
      customBlocklist: ["shomer-plus.onrender.com", "tiktok.com"],
      customAllowlist: [],
    });
    expect(iosXml).not.toContain("https://shomer-plus.onrender.com</string>\n      </array>\n      <key>DenyList");
    expect(iosXml).toContain("https://tiktok.com");

    const macXml = generateMacOsMobileConfig({
      deviceId: "dev_2",
      deviceName: "Test Mac",
      level: "kosher",
      blockGoogleImages: true,
      customBlocklist: ["shomer-plus.onrender.com", "tiktok.com"],
      customAllowlist: [],
    });
    const macDenySection = macXml.split("<key>PermittedURLs</key>")[0] ?? "";
    const macPermittedSection = macXml.split("<key>PermittedURLs</key>")[1] ?? "";
    expect(macDenySection).toContain("https://tiktok.com");
    expect(macDenySection).not.toContain("shomer-plus.onrender.com");
    expect(macPermittedSection).toContain("https://shomer-plus.onrender.com");

    const linuxScript = generateLinuxSetupScript({
      deviceId: "dev_3",
      deviceName: "Test Linux",
      level: "kosher",
      customBlocklist: ["shomer-plus.onrender.com", "tiktok.com"],
    });
    expect(linuxScript).toContain("0.0.0.0 tiktok.com");
    expect(linuxScript).not.toContain("0.0.0.0 shomer-plus.onrender.com");
  });
});
