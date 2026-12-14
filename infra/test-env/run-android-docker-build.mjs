#!/usr/bin/env node
/**
 * Shomer — Isolated Docker Android APK Build Verification
 *
 * Host-safety & cleanliness contract:
 *  - Mounts `mobile/android` READ-ONLY at `/src`.
 *  - Copies sources to `/tmp/android-build` inside an ephemeral Docker container.
 *  - Runs `gradle assembleDebug --no-daemon` entirely inside the container.
 *  - Prints the built debug APK size and destroys the container in `finally`,
 *    leaving ZERO `.gradle/` or `build/` files on the host workspace.
 *
 * Optional environment variables:
 *  - SHOMER_ANDROID_IMAGE  Docker image with Android SDK + Gradle (default: mingc/android-build-box:latest)
 *  - SHOMER_APK_OUT        Optional host path to copy the built APK to (off by default)
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const ANDROID_SRC_DIR = path.join(REPO_ROOT, "mobile", "android");

const ANDROID_IMAGE =
  process.env.SHOMER_ANDROID_IMAGE || "mingc/android-build-box:latest";
const OPTIONAL_APK_OUT = (process.env.SHOMER_APK_OUT || "").trim();

const RUN_ID = crypto.randomBytes(4).toString("hex");
const CONTAINER_NAME = `shomer-android-build-${RUN_ID}`;

let containerStarted = false;

function docker(args, opts = {}) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: opts.inherit ? "inherit" : ["ignore", "pipe", "pipe"],
    maxBuffer: 50 * 1024 * 1024,
  })?.trim();
}

function cleanup() {
  if (containerStarted) {
    try {
      docker(["rm", "-f", CONTAINER_NAME]);
    } catch {}
    containerStarted = false;
  }
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    cleanup();
    process.exit(130);
  });
}

function main() {
  if (!fs.existsSync(ANDROID_SRC_DIR)) {
    throw new Error(`Android source directory not found: ${ANDROID_SRC_DIR}`);
  }

  console.log("=========================================================");
  console.log("  SHOMER — Isolated Docker Android APK Build Verification");
  console.log("=========================================================");
  console.log(`  Source Mount:   ${ANDROID_SRC_DIR} -> /src (read-only)`);
  console.log(`  Docker Image:   ${ANDROID_IMAGE}`);
  console.log(`  Container:      ${CONTAINER_NAME}`);

  try {
    console.log("\n1. Starting ephemeral Android build container...");
    docker([
      "run",
      "-d",
      "--name",
      CONTAINER_NAME,
      "-v",
      `${ANDROID_SRC_DIR}:/src:ro`,
      ANDROID_IMAGE,
      "sleep",
      "900",
    ]);
    containerStarted = true;

    console.log("2. Copying /src -> /tmp/android-build and running `gradle assembleDebug --no-daemon`...");
    const buildCmd = [
      "set -euo pipefail",
      "rm -rf /tmp/android-build",
      "cp -r /src /tmp/android-build",
      "cd /tmp/android-build",
      "gradle assembleDebug --no-daemon",
    ].join(" && ");

    docker(["exec", CONTAINER_NAME, "bash", "-lc", buildCmd], { inherit: true });

    console.log("\n3. Verifying built debug APK inside container...");
    const apkPath = docker([
      "exec",
      CONTAINER_NAME,
      "bash",
      "-lc",
      'find /tmp/android-build -path "*/outputs/apk/debug/*.apk" -type f | head -n 1',
    ]);

    if (!apkPath) {
      throw new Error("Build completed, but no debug APK was found under /tmp/android-build/**/outputs/apk/debug/*.apk");
    }

    const sizeBytesStr = docker(["exec", CONTAINER_NAME, "stat", "-c", "%s", apkPath]);
    const sizeBytes = Number(sizeBytesStr);
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      throw new Error(`Invalid APK size reported for ${apkPath}: ${sizeBytesStr}`);
    }

    const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
    console.log(`   ✅ Built APK: ${apkPath}`);
    console.log(`   📦 APK Size:  ${sizeBytes.toLocaleString("en-US")} bytes (${sizeMb} MB)`);

    if (OPTIONAL_APK_OUT) {
      const targetPath = path.resolve(OPTIONAL_APK_OUT);
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      docker(["cp", `${CONTAINER_NAME}:${apkPath}`, targetPath]);
      console.log(`   💾 Copied APK to: ${targetPath}`);
    }

    console.log("\n✅ ANDROID DOCKER BUILD VERIFIED — 0 host .gradle or build/ artifacts left behind!");
  } finally {
    console.log("🧹 Destroying ephemeral Android build container...");
    cleanup();
  }
}

try {
  main();
} catch (err) {
  console.error("\n❌ ANDROID DOCKER BUILD FAILED:", err.message);
  process.exit(1);
}
