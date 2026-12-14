import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const AGENT_DIR = path.join(REPO_ROOT, "core", "agent");

const SERVER_HOST = (process.env.SHOMER_TEST_URL || "http://localhost:6001").replace(/\/$/, "");
const CONTAINER_NAME = `shomer-offline-e2e-${crypto.randomBytes(4).toString("hex")}`;

function assert(cond, msg) {
  if (!cond) throw new Error(`OFFLINE PERSISTENCE ASSERTION FAILED: ${msg}`);
}

function docker(args) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function toContainerUrl(hostUrl) {
  const parsed = new URL(hostUrl);
  if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
    parsed.hostname = "host.docker.internal";
  }
  return parsed.toString().replace(/\/$/, "");
}

function cleanup() {
  try {
    docker(["rm", "-f", CONTAINER_NAME]);
  } catch {}
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    cleanup();
    process.exit(130);
  });
}

async function main() {
  const serverFromContainer = toContainerUrl(SERVER_HOST);
  const email = `offline-${Date.now()}@shomer.test`;

  console.log(`1. Registering + creating pairing code against ${SERVER_HOST}...`);
  const regRes = await fetch(`${SERVER_HOST}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "register",
      name: "Offline Proof",
      email,
      password: "StrongPassword2026!",
    }),
  });
  assert(regRes.ok, `Register failed: ${regRes.status}`);
  const cookie = (regRes.headers.get("set-cookie") || "").split(";")[0];

  const devRes = await fetch(`${SERVER_HOST}/api/devices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ name: "Isolated Offline Client (Docker)", platform: "linux" }),
  });
  assert(devRes.ok, `Device create failed: ${devRes.status}`);
  const { pairing } = await devRes.json();

  try {
    console.log("2. Starting isolated Docker container & pairing Shomer agent...");
    docker([
      "run", "-d",
      "--name", CONTAINER_NAME,
      "--add-host=host.docker.internal:host-gateway",
      "-v", `${AGENT_DIR}:/shomer:ro`,
      "node:22-alpine",
      "sleep", "180",
    ]);
    docker(["exec", CONTAINER_NAME, "apk", "add", "--no-cache", "bind-tools"]);
    docker([
      "exec", CONTAINER_NAME,
      "node", "/shomer/shomer-agent.cjs", "pair",
      "--code", pairing.code,
      "--server", serverFromContainer,
    ]);

    console.log("3. Simulating unreachable Control Plane & fresh agent startup inside Docker...");
    docker([
      "exec", CONTAINER_NAME,
      "node", "-e",
      [
        "const fs = require('fs');",
        "const p = '/root/.shomer/agent-state.json';",
        "const s = JSON.parse(fs.readFileSync(p, 'utf8'));",
        "s.serverUrl = 'http://127.0.0.1:19999';",
        "fs.writeFileSync(p, JSON.stringify(s, null, 2));",
      ].join(" "),
    ]);

    docker([
      "exec", "-d",
      CONTAINER_NAME,
      "node", "/shomer/shomer-agent.cjs", "start", "--port", "53",
    ]);
    await new Promise((r) => setTimeout(r, 1500));

    const yt = docker(["exec", CONTAINER_NAME, "dig", "+short", "@127.0.0.1", "youtube.com"]);
    const img = docker(["exec", CONTAINER_NAME, "dig", "+short", "@127.0.0.1", "encrypted-tbn0.gstatic.com"]);
    const gg = docker(["exec", CONTAINER_NAME, "dig", "+short", "@127.0.0.1", "google.com"]);
    const wk = docker(["exec", CONTAINER_NAME, "dig", "+short", "@127.0.0.1", "wikipedia.org"]);

    console.log("4. OFFLINE RESTART PROOF (Control Plane = UNREACHABLE):");
    console.log(`   youtube.com                -> ${yt} (expected 0.0.0.0)`);
    console.log(`   encrypted-tbn0.gstatic.com -> ${img} (expected 0.0.0.0)`);
    console.log(`   google.com (SafeSearch)    -> ${gg} (expected 216.239.38.120)`);
    console.log(`   wikipedia.org (Allowed)    -> ${wk}`);

    assert(yt === "0.0.0.0", `youtube.com must remain blocked offline, got ${yt}`);
    assert(img === "0.0.0.0", `Google Images must remain blocked offline, got ${img}`);
    assert(gg === "216.239.38.120", `SafeSearch must remain enforced offline, got ${gg}`);
    assert(wk.length > 0 && wk !== "0.0.0.0", `wikipedia.org must still resolve, got ${wk}`);

    console.log("\n✅ DOCKER OFFLINE RESTART PERSISTENCE VERIFIED 100%!");
  } finally {
    cleanup();
  }
}

main().catch((err) => {
  console.error("❌ OFFLINE TEST FAILED:", err.message);
  process.exit(1);
});
