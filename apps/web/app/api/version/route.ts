import { ANDROID_RELEASE_MANIFEST } from "@/lib/domain/app-updates";
import {
  ANDROID_APK_CHECKSUM_BASE64URL,
  ANDROID_APK_SHA256_HEX,
  ANDROID_APK_URL,
  WINDOWS_INSTALLER_URL,
} from "@/lib/downloads";
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const VERSION = "0.0.1";
const INSTALLER_URL = WINDOWS_INSTALLER_URL;
const RESET_SCRIPT_URL = "/downloads/Reset-ShomerNetwork.ps1";

interface CachedChecksum {
  mtimeMs: number;
  sizeBytes: number;
  sha256: string;
}

let cachedInstaller: CachedChecksum | null = null;

async function getInstallerMetadata(): Promise<{
  sha256: string | null;
  sizeBytes: number | null;
}> {
  const exePath = path.join(process.cwd(), "public", "downloads", "ShomerSetup.exe");

  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(exePath);
  } catch {
    cachedInstaller = null;
    return { sha256: null, sizeBytes: null };
  }

  if (
    cachedInstaller &&
    cachedInstaller.mtimeMs === stat.mtimeMs &&
    cachedInstaller.sizeBytes === stat.size
  ) {
    return {
      sha256: cachedInstaller.sha256,
      sizeBytes: cachedInstaller.sizeBytes,
    };
  }

  const sha256 = await new Promise<string>((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(exePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });

  cachedInstaller = {
    mtimeMs: stat.mtimeMs,
    sizeBytes: stat.size,
    sha256,
  };

  return { sha256, sizeBytes: stat.size };
}

export async function GET() {
  const { sha256, sizeBytes } = await getInstallerMetadata();

  return NextResponse.json(
    {
      version: VERSION,
      installerUrl: INSTALLER_URL,
      resetScriptUrl: RESET_SCRIPT_URL,
      sha256,
      sizeBytes,
      androidApkUrl: ANDROID_APK_URL,
      androidApkSha256: ANDROID_APK_SHA256_HEX,
      androidApkChecksumBase64Url: ANDROID_APK_CHECKSUM_BASE64URL,
      android: ANDROID_RELEASE_MANIFEST,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    }
  );
}
