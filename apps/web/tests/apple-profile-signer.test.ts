import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { signMobileConfigIfConfigured } from "@/lib/server/apple-profile-signer";

const SAMPLE_MOBILECONFIG = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadDisplayName</key>
  <string>Shomer+ Test Profile</string>
  <key>PayloadIdentifier</key>
  <string>il.shomer.test.profile</string>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;

function hasOpenSsl(): boolean {
  try {
    execFileSync("openssl", ["version"], { stdio: ["ignore", "pipe", "pipe"] });
    return true;
  } catch {
    return false;
  }
}

describe("Apple .mobileconfig PKCS#7 Signer (NextDNS parity)", () => {
  it("gracefully returns unsigned UTF-8 XML when signing env vars are not configured", () => {
    const res = signMobileConfigIfConfigured(SAMPLE_MOBILECONFIG, { env: {} });
    expect(res.signed).toBe(false);
    expect(res.payload.toString("utf8")).toBe(SAMPLE_MOBILECONFIG);
  });

  it("returns unsigned XML when only one of cert/key env vars is set", () => {
    const res = signMobileConfigIfConfigured(SAMPLE_MOBILECONFIG, {
      env: { APPLE_PROFILE_SIGN_CERT_PEM: "-----BEGIN CERTIFICATE-----\nFAKE\n-----END CERTIFICATE-----" },
    });
    expect(res.signed).toBe(false);
    expect(res.payload.toString("utf8")).toBe(SAMPLE_MOBILECONFIG);
  });

  it("falls back gracefully if openssl binary is unavailable", () => {
    const res = signMobileConfigIfConfigured(SAMPLE_MOBILECONFIG, {
      env: {
        APPLE_PROFILE_SIGN_CERT_PEM: "-----BEGIN CERTIFICATE-----\nFAKE\n-----END CERTIFICATE-----",
        APPLE_PROFILE_SIGN_KEY_PEM: "-----BEGIN PRIVATE KEY-----\nFAKE\n-----END PRIVATE KEY-----",
      },
      opensslBin: "nonexistent-openssl-binary-for-test",
    });
    expect(res.signed).toBe(false);
    expect(res.payload.toString("utf8")).toBe(SAMPLE_MOBILECONFIG);
  });

  it.skipIf(!hasOpenSsl())(
    "signs .mobileconfig XML into valid DER PKCS#7 (CMS) with a real self-signed certificate",
    () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shomer-sign-test-"));
      try {
        const keyPath = path.join(tmpDir, "test.key");
        const certPath = path.join(tmpDir, "test.crt");
        const signedDerPath = path.join(tmpDir, "signed.mobileconfig");

        execFileSync(
          "openssl",
          [
            "req",
            "-x509",
            "-newkey",
            "rsa:2048",
            "-keyout",
            keyPath,
            "-out",
            certPath,
            "-days",
            "1",
            "-nodes",
            "-subj",
            "/CN=ShomerPlus Test Signer/O=ShomerPlus",
          ],
          { stdio: ["ignore", "pipe", "pipe"], timeout: 15_000 }
        );

        const certPem = fs.readFileSync(certPath, "utf8");
        const keyPem = fs.readFileSync(keyPath, "utf8");

        // Test escaped newline format as commonly stored in cloud env vars
        const res = signMobileConfigIfConfigured(SAMPLE_MOBILECONFIG, {
          env: {
            APPLE_PROFILE_SIGN_CERT_PEM: certPem.replace(/\r?\n/g, "\\n"),
            APPLE_PROFILE_SIGN_KEY_PEM: keyPem.replace(/\r?\n/g, "\\n"),
          },
        });

        expect(res.signed).toBe(true);
        // Valid DER PKCS#7 ContentInfo starts with ASN.1 SEQUENCE tag (0x30)
        expect(res.payload[0]).toBe(0x30);
        expect(res.payload.length).toBeGreaterThan(SAMPLE_MOBILECONFIG.length);

        // Verify signature & extract embedded XML payload via openssl smime -verify
        fs.writeFileSync(signedDerPath, res.payload);
        const verifiedOut = execFileSync(
          "openssl",
          [
            "smime",
            "-verify",
            "-in",
            signedDerPath,
            "-inform",
            "DER",
            "-binary",
            "-noverify",
            "-certfile",
            certPath,
          ],
          { stdio: ["ignore", "pipe", "pipe"], timeout: 15_000 }
        ).toString("utf8");

        expect(verifiedOut.replace(/\r+/g, "")).toBe(SAMPLE_MOBILECONFIG.replace(/\r+/g, ""));
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }
  );
});
