import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const AGENT_DIR = path.join(REPO_ROOT, "core", "agent");
const WEB_DIR = path.join(REPO_ROOT, "apps", "web");

const RUN_ID = crypto.randomBytes(4).toString("hex");
const NETWORK_NAME = `shomer-e2e-net-${RUN_ID}`;
const PG_CONTAINER = `shomer-e2e-pg-${RUN_ID}`;
const WEB_CONTAINER = `shomer-e2e-web-${RUN_ID}`;
const AGENT_CONTAINER = `shomer-e2e-agent-${RUN_ID}`;
const WEB_IMAGE = `shomer-e2e-web-img:${RUN_ID}`;

const createdContainers = [];
let createdNetwork = false;
let builtWebImage = false;

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

function docker(args, opts = {}) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: opts.inherit ? "inherit" : ["ignore", "pipe", "pipe"],
  })?.trim();
}

function toContainerUrl(hostUrl) {
  const parsed = new URL(hostUrl);
  if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
    parsed.hostname = "host.docker.internal";
  }
  return parsed.toString().replace(/\/$/, "");
}

async function isReachable(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    return res.status < 500;
  } catch {
    return false;
  }
}

async function waitForHttp(url, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isReachable(url)) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function waitForPostgres(containerName, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      docker(["exec", containerName, "pg_isready", "-U", "shomer", "-d", "shomer"]);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error(`Timed out waiting for PostgreSQL container ${containerName}`);
}

function cleanup() {
  for (const name of createdContainers.reverse()) {
    try {
      docker(["rm", "-f", name]);
    } catch {}
  }
  createdContainers.length = 0;

  if (createdNetwork) {
    try {
      docker(["network", "rm", NETWORK_NAME]);
    } catch {}
    createdNetwork = false;
  }

  if (builtWebImage) {
    try {
      docker(["rmi", "-f", WEB_IMAGE]);
    } catch {}
    builtWebImage = false;
  }
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    cleanup();
    process.exit(130);
  });
}

async function main() {
  let serverHost = (process.env.SHOMER_TEST_URL || "").trim().replace(/\/$/, "");
  let serverFromContainer = "";
  let useEphemeralStack = process.env.SHOMER_E2E_EPHEMERAL === "1";

  if (!serverHost && !useEphemeralStack) {
    const defaultUrl = "http://localhost:6001";
    if (await isReachable(defaultUrl)) {
      serverHost = defaultUrl;
    } else {
      useEphemeralStack = true;
    }
  }

  try {
    if (useEphemeralStack) {
      console.log("0. Starting ephemeral Docker PostgreSQL + Shomer Web stack...");
      docker(["network", "create", NETWORK_NAME]);
      createdNetwork = true;

      docker([
        "run", "-d",
        "--name", PG_CONTAINER,
        "--network", NETWORK_NAME,
        "-e", "POSTGRES_USER=shomer",
        "-e", "POSTGRES_PASSWORD=shomer_e2e_password",
        "-e", "POSTGRES_DB=shomer",
        "postgres:16-alpine",
      ]);
      createdContainers.push(PG_CONTAINER);
      await waitForPostgres(PG_CONTAINER);

      console.log("   Building ephemeral shomer-web image from apps/web/Dockerfile...");
      docker(["build", "-t", WEB_IMAGE, "-f", path.join(WEB_DIR, "Dockerfile"), WEB_DIR]);
      builtWebImage = true;

      docker([
        "run", "-d",
        "--name", WEB_CONTAINER,
        "--network", NETWORK_NAME,
        "-p", "0:3000",
        "-e", "NODE_ENV=production",
        "-e", "SHOMER_SESSION_SECRET=e2e-ephemeral-session-secret-32chars-min",
        "-e", `DATABASE_URL=postgresql://shomer:shomer_e2e_password@${PG_CONTAINER}:5432/shomer`,
        WEB_IMAGE,
      ]);
      createdContainers.push(WEB_CONTAINER);

      const mappedPort = docker(["port", WEB_CONTAINER, "3000/tcp"]).split(":").pop();
      serverHost = `http://127.0.0.1:${mappedPort}`;
      serverFromContainer = `http://${WEB_CONTAINER}:3000`;
      await waitForHttp(serverHost, 60000);
      console.log(`   Ephemeral stack ready at ${serverHost} (internal: ${serverFromContainer})`);
    } else {
      serverFromContainer = toContainerUrl(serverHost);
      console.log(`0. Using target Shomer server at ${serverHost} (container URL: ${serverFromContainer})`);
    }

    const email = `docker-e2e-${Date.now()}@shomer.test`;

    console.log("1. Registering family account on Shomer Control Plane (PostgreSQL-backed)...");
    const regRes = await fetch(`${serverHost}/api/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "register",
        name: "Docker Isolated Family",
        email,
        password: "StrongPassword2026!",
      }),
    });
    assert(regRes.ok, `Register failed: ${regRes.status}`);
    const cookie = (regRes.headers.get("set-cookie") || "").split(";")[0];
    assert(cookie.startsWith("shomer_session="), "Missing session cookie");

    console.log("2. Generating SHMR-XXXX pairing code for isolated Linux container...");
    const pairCodeRes = await fetch(`${serverHost}/api/devices`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ name: "Isolated Linux Desktop (Docker)", platform: "linux" }),
    });
    assert(pairCodeRes.ok, `Create pairing code failed: ${pairCodeRes.status}`);
    const { pairing } = await pairCodeRes.json();
    console.log(`   Generated Pairing Code: ${pairing.code}`);

    console.log("3. Starting isolated Alpine Linux Docker container (node:22-alpine)...");
    const runArgs = ["run", "-d", "--name", AGENT_CONTAINER];
    if (createdNetwork) {
      runArgs.push("--network", NETWORK_NAME);
    } else {
      runArgs.push("--add-host=host.docker.internal:host-gateway");
    }
    runArgs.push("-v", `${AGENT_DIR}:/shomer:ro`, "node:22-alpine", "sleep", "180");
    docker(runArgs);
    createdContainers.push(AGENT_CONTAINER);

    console.log("4. Installing DNS tools (bind-tools) inside container & pairing Shomer...");
    docker(["exec", AGENT_CONTAINER, "apk", "add", "--no-cache", "bind-tools"]);
    const pairOut = docker([
      "exec", AGENT_CONTAINER,
      "node", "/shomer/shomer-agent.cjs", "pair",
      "--code", pairing.code,
      "--server", serverFromContainer,
    ]);
    console.log(`   ${pairOut.replace(/\n/g, "\n   ")}`);

    console.log("5. Starting Shomer local DNS engine on port 53 inside isolated container...");
    docker([
      "exec", "-d",
      "-e", "SHOMER_POLL_MS=1500",
      AGENT_CONTAINER,
      "node", "/shomer/shomer-agent.cjs", "start", "--port", "53",
    ]);
    await new Promise((r) => setTimeout(r, 1500));

    console.log("6. Verifying REAL DNS enforcement under KOSHER policy inside Docker:");
    const ytKosher = docker(["exec", AGENT_CONTAINER, "dig", "+short", "@127.0.0.1", "youtube.com"]);
    const imgKosher = docker(["exec", AGENT_CONTAINER, "dig", "+short", "@127.0.0.1", "encrypted-tbn0.gstatic.com"]);
    const tiktokKosher = docker(["exec", AGENT_CONTAINER, "dig", "+short", "@127.0.0.1", "tiktok.com"]);
    const googleSafe = docker(["exec", AGENT_CONTAINER, "dig", "+short", "@127.0.0.1", "google.com"]);
    const wikiAllowed = docker(["exec", AGENT_CONTAINER, "dig", "+short", "@127.0.0.1", "wikipedia.org"]);

    console.log(`   youtube.com                -> ${ytKosher} (expected 0.0.0.0)`);
    console.log(`   encrypted-tbn0.gstatic.com -> ${imgKosher} (expected 0.0.0.0)`);
    console.log(`   tiktok.com                 -> ${tiktokKosher} (expected 0.0.0.0)`);
    console.log(`   google.com (SafeSearch)    -> ${googleSafe} (expected 216.239.38.120)`);
    console.log(`   wikipedia.org (Allowed)    -> ${wikiAllowed}`);

    assert(ytKosher === "0.0.0.0", `Expected youtube.com blocked, got ${ytKosher}`);
    assert(imgKosher === "0.0.0.0", `Expected Google Images blocked, got ${imgKosher}`);
    assert(tiktokKosher === "0.0.0.0", `Expected tiktok.com blocked, got ${tiktokKosher}`);
    assert(googleSafe === "216.239.38.120", `Expected SafeSearch VIP, got ${googleSafe}`);
    assert(wikiAllowed.length > 0 && wikiAllowed !== "0.0.0.0", "Expected real IP for wikipedia.org");

    console.log("7. Remotely updating policy from Control Plane (kosher -> basic, blockGoogleImages=false)...");
    const devListRes = await fetch(`${serverHost}/api/devices`, { headers: { Cookie: cookie } });
    assert(devListRes.ok, `List devices failed: ${devListRes.status}`);
    const { devices } = await devListRes.json();
    const deviceId = devices[0].id;

    const patchRes = await fetch(`${serverHost}/api/devices/${deviceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ patch: { level: "basic", blockGoogleImages: false } }),
    });
    assert(patchRes.ok, `Remote policy update failed: ${patchRes.status}`);

    console.log("   Waiting 3.2s for isolated Docker container to auto-sync & hot-reload...");
    await new Promise((r) => setTimeout(r, 3200));

    const ytAfter = docker(["exec", AGENT_CONTAINER, "dig", "+short", "@127.0.0.1", "youtube.com"]);
    const pornAfter = docker(["exec", AGENT_CONTAINER, "dig", "+short", "@127.0.0.1", "pornhub.com"]);
    const cacheRaw = docker(["exec", AGENT_CONTAINER, "cat", "/root/.shomer/policy-cache.json"]);
    const cacheJson = JSON.parse(cacheRaw);

    console.log(`   youtube.com (after Basic)  -> ${ytAfter} (expected real IP)`);
    console.log(`   pornhub.com (still locked) -> ${pornAfter} (expected 0.0.0.0)`);
    console.log(`   Local cache policyVersion  -> v${cacheJson.policyVersion} (level: ${cacheJson.policy.level})`);

    assert(ytAfter.length > 0 && ytAfter !== "0.0.0.0", `Expected youtube.com allowed after Basic, got ${ytAfter}`);
    assert(pornAfter === "0.0.0.0", `Expected pornhub.com STILL blocked, got ${pornAfter}`);
    assert(cacheJson.policyVersion === 2, `Expected cached policyVersion=2, got ${cacheJson.policyVersion}`);

    console.log("\n✅ ALL ISOLATED DOCKER E2E CHECKS PASSED 100%!");
  } finally {
    cleanup();
  }
}

main().catch((err) => {
  console.error("❌ DOCKER E2E FAILED:", err.message);
  process.exit(1);
});
