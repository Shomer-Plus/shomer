import { describe, expect, it } from "vitest";
import {
  deterministicUuid,
  generateMacOsMobileConfig,
  slugifyDeviceName,
} from "@/lib/macos-profile-builder";
import { generateLinuxSetupScript } from "@/lib/linux-script-builder";

const RFC4122_V4_RE =
  /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/i;

function extractPayloadUuids(xml: string): string[] {
  return Array.from(
    xml.matchAll(/<key>PayloadUUID<\/key>\s*<string>([^<]+)<\/string>/g)
  ).map((m) => m[1]);
}

describe("macOS .mobileconfig builder", () => {
  it("generates a valid Apple .mobileconfig XML with DoH, BuiltIn WebContentFilter, and deterministic RFC 4122 UUIDs", () => {
    const opts = {
      deviceId: "dev-mac-01",
      deviceName: "Eli's MacBook & Pro",
      level: "kosher" as const,
      blockGoogleImages: true,
      customBlocklist: ["bad-site.com", "https://www.distraction.org/feed"],
      customAllowlist: ["trusted-school.edu", "https://docs.example.org/math"],
      lockProfileRemoval: true,
      guardianPin: "482910",
    };

    const xml = generateMacOsMobileConfig(opts);
    const xmlRepeat = generateMacOsMobileConfig(opts);

    // Deterministic output across runs
    expect(xml).toBe(xmlRepeat);

    // Apple plist structure
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain(
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
    );
    expect(xml).toContain("<string>com.apple.dnsSettings.managed</string>");
    expect(xml).toContain("<string>HTTPS</string>");
    expect(xml).toContain(
      "<string>https://family.cloudflare-dns.com/dns-query</string>"
    );
    expect(xml).toContain("<string>com.apple.webcontent-filter</string>");
    expect(xml).not.toContain("<string>com.apple.WebContentFilter</string>");
    expect(xml).toContain("<key>DenyListURLs</key>");
    expect(xml).not.toContain("<key>BlackList</key>");
    expect(xml).toContain("<key>FilterType</key>\n      <string>BuiltIn</string>");
    expect(xml).toContain("<key>AutoFilterEnabled</key>\n      <true/>");

    // XML escaping of device name
    expect(xml).toContain("Eli&apos;s MacBook &amp; Pro");

    // Google Images + custom blocklist + custom allowlist
    expect(xml).toContain("<string>https://images.google.com</string>");
    expect(xml).toContain("<string>https://encrypted-tbn0.gstatic.com</string>");
    expect(xml).toContain("<string>https://bad-site.com</string>");
    expect(xml).toContain("<string>https://distraction.org</string>");
    expect(xml).toContain("<key>PermittedURLs</key>");
    expect(xml).toContain("<string>https://trusted-school.edu</string>");
    expect(xml).toContain("<string>https://docs.example.org</string>");

    // Removal password payload & lock
    expect(xml).toContain("<string>com.apple.profileRemovalPassword</string>");
    expect(xml).toContain("<key>RemovalPassword</key>\n      <string>482910</string>");
    expect(xml).toContain("<key>PayloadRemovalDisallowed</key>\n  <true/>");

    // Valid, distinct RFC 4122 v4 hex UUIDs (dns, webfilter, removal-password, profile root)
    const uuids = extractPayloadUuids(xml);
    expect(uuids).toHaveLength(4);
    expect(new Set(uuids).size).toBe(4);
    for (const uuid of uuids) {
      expect(uuid).toMatch(RFC4122_V4_RE);
    }
  });

  it("uses security.cloudflare-dns.com for basic level and family.cloudflare-dns.com for family/strict/kosher", () => {
    const basicXml = generateMacOsMobileConfig({
      deviceId: "dev-basic",
      level: "basic",
      blockGoogleImages: false,
    });
    expect(basicXml).toContain(
      "<string>https://security.cloudflare-dns.com/dns-query</string>"
    );
    expect(basicXml).not.toContain("https://images.google.com");

    for (const level of ["family", "strict", "kosher"] as const) {
      const xml = generateMacOsMobileConfig({
        deviceId: `dev-${level}`,
        level,
        blockGoogleImages: false,
      });
      expect(xml).toContain(
        "<string>https://family.cloudflare-dns.com/dns-query</string>"
      );
    }
  });

  it("never emits PayloadRemovalDisallowed=true when PIN is empty or shorter than 4 characters", () => {
    for (const pin of ["", "   ", "123"]) {
      const xml = generateMacOsMobileConfig({
        deviceId: "dev-nopin",
        level: "family",
        blockGoogleImages: false,
        lockProfileRemoval: true,
        guardianPin: pin,
      });
      expect(xml).toContain("<key>PayloadRemovalDisallowed</key>\n  <false/>");
      expect(xml).not.toContain("com.apple.profileRemovalPassword");
      const uuids = extractPayloadUuids(xml);
      expect(uuids).toHaveLength(3);
      for (const uuid of uuids) {
        expect(uuid).toMatch(RFC4122_V4_RE);
      }
    }
  });

  it("produces deterministic UUIDs and clean filename slugs", () => {
    const u1 = deterministicUuid("shomer:macos:profile:dev-1");
    const u2 = deterministicUuid("shomer:macos:profile:dev-1");
    const u3 = deterministicUuid("shomer:macos:profile:dev-2");
    expect(u1).toBe(u2);
    expect(u1).not.toBe(u3);
    expect(u1).toMatch(RFC4122_V4_RE);

    expect(slugifyDeviceName("Home MacBook Pro!", "dev-1")).toBe("home-macbook-pro");
    expect(slugifyDeviceName("מחשב נייד", "dev-abc")).toBe("dev-abc");
  });

  it("subtracts customAllowlist from DenyListURLs and rejects malformed hostnames", () => {
    const xml = generateMacOsMobileConfig({
      deviceId: "dev-mac-allow",
      level: "kosher",
      blockGoogleImages: false,
      customBlocklist: ["bad-site.com", "..", ".com", "-example.com"],
      customAllowlist: ["youtube.com", "bad-site.com", "trusted.edu"],
    });

    const denyBlock = xml.split("<key>DenyListURLs</key>")[1]?.split("</array>")[0] ?? "";
    const permitBlock = xml.split("<key>PermittedURLs</key>")[1]?.split("</array>")[0] ?? "";

    expect(denyBlock).toContain("<string>https://tiktok.com</string>");
    expect(denyBlock).not.toContain("<string>https://youtube.com</string>");
    expect(denyBlock).not.toContain("<string>https://bad-site.com</string>");
    expect(denyBlock).not.toContain("..");
    expect(denyBlock).not.toContain("<string>https://.com</string>");
    expect(denyBlock).not.toContain("-example.com");

    expect(permitBlock).toContain("<string>https://youtube.com</string>");
    expect(permitBlock).toContain("<string>https://bad-site.com</string>");
    expect(permitBlock).toContain("<string>https://trusted.edu</string>");
  });

  it("routes macOS DNSSettings.ServerURL to per-family /api/doh/<token>, omits Cloudflare ServerAddresses, and emits ProhibitDisablement when locked/supervised", () => {
    const xml = generateMacOsMobileConfig({
      deviceId: "dev_mac_999",
      deviceName: "Family iMac",
      level: "family",
      blockGoogleImages: false,
      dohToken: "dev_mac_999",
      dohOrigin: "https://shomer.example.org",
      supervisedMode: true,
    });

    expect(xml).toContain(
      "<string>https://shomer.example.org/api/doh/dev_mac_999</string>"
    );
    expect(xml).not.toContain("https://family.cloudflare-dns.com/dns-query");
    expect(xml).not.toContain("<key>ServerAddresses</key>");
    expect(xml).toContain("<key>ProhibitDisablement</key>\n        <true/>");

    // Unlocked without supervisedMode omits ProhibitDisablement and falls back to render origin
    const unlockedXml = generateMacOsMobileConfig({
      deviceId: "dev_mac_unlocked",
      level: "basic",
      blockGoogleImages: false,
      lockProfileRemoval: false,
      dohToken: "tok_mac_02",
    });
    expect(unlockedXml).toContain(
      "<string>https://shomer-plus.onrender.com/api/doh/tok_mac_02</string>"
    );
    expect(unlockedXml).not.toContain("<key>ProhibitDisablement</key>");
  });
});

describe("Linux systemd-resolved DoT script builder", () => {
  it("generates a clean LF-only Bash script with --install, --reset, DoT config, and automatic rollback", () => {
    const script = generateLinuxSetupScript({
      deviceId: "dev-linux-01",
      deviceName: "Ubuntu Workstation",
      level: "family",
      customBlocklist: ["blocked-example.com", "invalid domain!", "..", ".com", "-example.com"],
    });

    // POSIX/Bash safety & LF-only line endings
    expect(script.startsWith("#!/usr/bin/env bash\n")).toBe(true);
    expect(script).toContain("set -euo pipefail");
    expect(script).not.toContain("\r");

    // systemd-resolved drop-in with Cloudflare Family IPv4+IPv6 DoT + global routing + fallback
    expect(script).toContain('CONF_DIR="/etc/systemd/resolved.conf.d"');
    expect(script).toContain('CONF_FILE="${CONF_DIR}/99-shomer.conf"');
    expect(script).toContain('PRIMARY_DNS="1.1.1.3#family.cloudflare-dns.com 2606:4700:4700::1113#family.cloudflare-dns.com"');
    expect(script).toContain('FALLBACK_DNS="1.0.0.3#family.cloudflare-dns.com 2606:4700:4700::1003#family.cloudflare-dns.com"');
    expect(script).toContain("Domains=~.");
    expect(script).toContain("DNSOverTLS=yes");
    expect(script).toContain("if ! systemctl restart systemd-resolved; then reset_dns; exit 1; fi");
    expect(script).toContain("systemctl restart systemd-resolved || true");
    expect(script).toContain('if [ -s "$HOSTS_FILE" ] && [ -n "$(tail -c 1 "$HOSTS_FILE")" ]; then');

    // Live DNS verification + automatic rollback
    expect(script).toContain("verify_dns_resolution");
    expect(script).toContain("resolvectl query cloudflare.com");
    expect(script).toContain("if ! verify_dns_resolution; then");
    expect(script).toContain("reset_dns");

    // --install (default) and --reset modes + cache flushing
    expect(script).toContain('MODE="${1:---install}"');
    expect(script).toContain("--install)");
    expect(script).toContain("--reset)");
    expect(script).toContain('rm -f "$CONF_FILE"');
    expect(script).toContain("resolvectl flush-caches");

    // Valid custom blocklist sanitized into IPv4 + IPv6 hosts block; invalid domains dropped
    expect(script).toContain("0.0.0.0 blocked-example.com");
    expect(script).toContain(":: blocked-example.com");
    expect(script).not.toContain("invalid domain!");
    expect(script).not.toContain("0.0.0.0 ..");
    expect(script).not.toContain("0.0.0.0 .com");
    expect(script).not.toContain("0.0.0.0 -example.com");
  });

  it("uses adult-safe family.cloudflare-dns.com IPv4+IPv6 DoT upstreams even for basic policy level", () => {
    const script = generateLinuxSetupScript({
      deviceId: "dev-linux-basic",
      level: "basic",
    });

    expect(script).toContain('PRIMARY_DNS="1.1.1.3#family.cloudflare-dns.com 2606:4700:4700::1113#family.cloudflare-dns.com"');
    expect(script).toContain('FALLBACK_DNS="1.0.0.3#family.cloudflare-dns.com 2606:4700:4700::1003#family.cloudflare-dns.com"');
  });
});
