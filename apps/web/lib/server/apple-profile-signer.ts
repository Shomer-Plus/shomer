/**
 * Server Module: Optional PKCS#7 (CMS) Signing for Apple `.mobileconfig` Profiles.
 *
 * When `APPLE_PROFILE_SIGN_CERT_PEM` and `APPLE_PROFILE_SIGN_KEY_PEM` (plus optional
 * `APPLE_PROFILE_SIGN_CHAIN_PEM`) are configured, signs the XML plist into DER PKCS#7
 * via `openssl smime -sign -nodetach -outform DER` so iOS/iPadOS/macOS displays the
 * profile as "Verified". Uses `execFileSync` (no shell) and cleans up all temporary
 * key/cert files in a `finally` block.
 *
 * When credentials are not configured, gracefully returns the unsigned UTF-8 XML payload.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface SignedMobileConfigResult {
  payload: Buffer;
  signed: boolean;
}

export interface SignMobileConfigOptions {
  env?: Record<string, string | undefined>;
  opensslBin?: string;
}

function normalizePem(raw: string | undefined): string {
  if (!raw) return "";
  return raw.trim().replace(/\\n/g, "\n");
}

export function signMobileConfigIfConfigured(
  xml: string,
  options?: SignMobileConfigOptions
): SignedMobileConfigResult {
  const env = options?.env ?? process.env;
  const certPem = normalizePem(env.APPLE_PROFILE_SIGN_CERT_PEM);
  const keyPem = normalizePem(env.APPLE_PROFILE_SIGN_KEY_PEM);
  const chainPem = normalizePem(env.APPLE_PROFILE_SIGN_CHAIN_PEM);

  if (!certPem || !keyPem) {
    return {
      payload: Buffer.from(xml, "utf8"),
      signed: false,
    };
  }

  const opensslBin = options?.opensslBin ?? "openssl";
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shomer-apple-sign-"));

  try {
    const inPath = path.join(tmpDir, "profile.mobileconfig");
    const outPath = path.join(tmpDir, "profile.signed.mobileconfig");
    const certPath = path.join(tmpDir, "signer.crt");
    const keyPath = path.join(tmpDir, "signer.key");

    fs.writeFileSync(inPath, xml, { encoding: "utf8", mode: 0o600 });
    fs.writeFileSync(certPath, certPem, { encoding: "utf8", mode: 0o600 });
    fs.writeFileSync(keyPath, keyPem, { encoding: "utf8", mode: 0o600 });

    const args = [
      "smime",
      "-sign",
      "-signer",
      certPath,
      "-inkey",
      keyPath,
      "-in",
      inPath,
      "-out",
      outPath,
      "-outform",
      "DER",
      "-nodetach",
      "-binary",
    ];

    if (chainPem) {
      const chainPath = path.join(tmpDir, "chain.crt");
      fs.writeFileSync(chainPath, chainPem, { encoding: "utf8", mode: 0o600 });
      args.push("-certfile", chainPath);
    }

    execFileSync(/*turbopackIgnore: true*/ opensslBin, args, {
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15_000,
    });

    const signedDer = fs.readFileSync(outPath);
    if (signedDer.length === 0) {
      return {
        payload: Buffer.from(xml, "utf8"),
        signed: false,
      };
    }

    return {
      payload: signedDer,
      signed: true,
    };
  } catch (err) {
    console.warn(
      "[apple-profile-signer] PKCS#7 signing failed; falling back to unsigned XML:",
      err instanceof Error ? err.message : String(err)
    );
    return {
      payload: Buffer.from(xml, "utf8"),
      signed: false,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore best-effort temp directory cleanup errors
    }
  }
}
