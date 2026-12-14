#!/usr/bin/env node
/**
 * Shomer — Isolated Docker Visual E2E Video Lab
 *
 * Host-safety contract:
 *  - NEVER modifies host DNS, Firewall, or Registry.
 *  - Runs 100% inside an ephemeral Playwright+Chromium Docker container
 *    (mcr.microsoft.com/playwright:v1.52.0-noble) with read-only agent mount.
 *  - Always destroys the container and temporary staging directory in `finally`.
 *
 * Optional environment variables:
 *  - SHOMER_TEST_URL         Target web URL on host (default: http://localhost:6002)
 *  - SHOMER_CONTAINER_URL    Override URL reachable from container (default: http://host.docker.internal:6002)
 *  - SHOMER_VIDEO_OUT_DIR    Directory where recorded .webm videos are copied (default: infra/test-env/videos)
 *  - SHOMER_PLAYWRIGHT_IMAGE Docker image (default: mcr.microsoft.com/playwright:v1.52.0-noble)
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const AGENT_DIR = path.join(REPO_ROOT, "core", "agent");

const DEFAULT_HOST_URL = "http://localhost:6002";
const PLAYWRIGHT_IMAGE =
  process.env.SHOMER_PLAYWRIGHT_IMAGE || "mcr.microsoft.com/playwright:v1.52.0-noble";
const VIDEO_OUT_DIR = path.resolve(
  process.env.SHOMER_VIDEO_OUT_DIR || path.join(REPO_ROOT, "infra", "test-env", "videos")
);

const RUN_ID = crypto.randomBytes(4).toString("hex");
const CONTAINER_NAME = `shomer-visual-e2e-${RUN_ID}`;
const TEMP_WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), `shomer-visual-e2e-${RUN_ID}-`));

let containerStarted = false;

function docker(args, opts = {}) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: opts.inherit ? "inherit" : ["ignore", "pipe", "pipe"],
    maxBuffer: 50 * 1024 * 1024,
  })?.trim();
}

function toContainerUrl(hostUrl) {
  const parsed = new URL(hostUrl);
  if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
    parsed.hostname = "host.docker.internal";
  }
  return parsed.toString().replace(/\/$/, "");
}

async function assertReachable(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.status >= 500) {
      throw new Error(`HTTP ${res.status}`);
    }
  } catch (err) {
    throw new Error(
      `Shomer web server is not reachable at ${url} (${err.message}). Start the server or set SHOMER_TEST_URL.`
    );
  }
}

function cleanup() {
  if (containerStarted) {
    try {
      docker(["rm", "-f", CONTAINER_NAME]);
    } catch {}
    containerStarted = false;
  }
  try {
    fs.rmSync(TEMP_WORK_DIR, { recursive: true, force: true });
  } catch {}
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    cleanup();
    process.exit(130);
  });
}

function buildContainerRunnerScript() {
  return `import { execFileSync, spawn } from "node:child_process";
import dns from "node:dns/promises";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const SERVER_URL = process.env.SHOMER_CONTAINER_URL || "http://host.docker.internal:6002";
const WORK_DIR = "/work";
const AGENT_SCRIPT = "/shomer/shomer-agent.cjs";

function assert(cond, msg) {
  if (!cond) throw new Error("ASSERTION FAILED: " + msg);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const candidatePaths = [
    "playwright",
    "playwright-core",
    "/usr/lib/node_modules/playwright",
    "/usr/lib/node_modules/playwright-core",
    "/usr/local/lib/node_modules/playwright",
    "/usr/local/lib/node_modules/playwright-core",
    "/tmp/pw-node/node_modules/playwright-core",
  ];
  for (const mod of candidatePaths) {
    try {
      const pw = require(mod);
      if (pw && pw.chromium) return pw;
    } catch {}
  }

  console.log("[Container] Resolving playwright-core JS wrapper (browsers already preinstalled)...");
  fs.mkdirSync("/tmp/pw-node", { recursive: true });
  execFileSync(
    "npm",
    ["install", "--no-save", "--prefix", "/tmp/pw-node", "playwright-core@1.52.0"],
    {
      stdio: "inherit",
      env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: "1" },
    }
  );
  return require("/tmp/pw-node/node_modules/playwright-core");
}

async function resolveViaLocalDns(domain) {
  const resolver = new dns.Resolver();
  resolver.setServers(["127.0.0.1"]);
  try {
    const ips = await resolver.resolve4(domain);
    return ips;
  } catch (err) {
    return { error: err.code || err.message };
  }
}

async function waitForLocalDns(timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await resolveViaLocalDns("pornhub.com");
    if (Array.isArray(res) && res[0] === "0.0.0.0") return;
    await sleep(300);
  }
  throw new Error("Timed out waiting for shomer-agent.cjs DNS on 127.0.0.1:53");
}

async function injectStepBanner(page, stepLabel, title, detail = "") {
  try {
    await page.evaluate(
      ({ stepLabel, title, detail }) => {
        let el = document.getElementById("__shomer_e2e_banner");
        if (!el) {
          el = document.createElement("div");
          el.id = "__shomer_e2e_banner";
          Object.assign(el.style, {
            position: "fixed",
            bottom: "16px",
            left: "16px",
            right: "16px",
            zIndex: "2147483647",
            background: "rgba(10, 15, 28, 0.92)",
            color: "#f8fafc",
            border: "1px solid rgba(56, 189, 248, 0.45)",
            borderRadius: "12px",
            padding: "12px 16px",
            fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
            boxShadow: "0 12px 32px rgba(0, 0, 0, 0.45)",
            backdropFilter: "blur(10px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            direction: "ltr",
            pointerEvents: "none",
          });
          document.body.appendChild(el);
        }
        el.innerHTML = "";
        const left = document.createElement("div");
        const badge = document.createElement("span");
        badge.textContent = stepLabel;
        Object.assign(badge.style, {
          display: "inline-block",
          background: "#0ea5e9",
          color: "#04121f",
          fontWeight: "700",
          fontSize: "11px",
          padding: "2px 8px",
          borderRadius: "999px",
          marginRight: "10px",
          letterSpacing: "0.04em",
        });
        const heading = document.createElement("span");
        heading.textContent = title;
        Object.assign(heading.style, { fontWeight: "700", fontSize: "14px" });
        left.appendChild(badge);
        left.appendChild(heading);
        if (detail) {
          const sub = document.createElement("div");
          sub.textContent = detail;
          Object.assign(sub.style, {
            marginTop: "4px",
            fontSize: "12px",
            color: "#94a3b8",
          });
          left.appendChild(sub);
        }
        const tag = document.createElement("span");
        tag.textContent = "SHOMER DOCKER E2E";
        Object.assign(tag.style, {
          fontSize: "11px",
          fontWeight: "600",
          color: "#38bdf8",
          whiteSpace: "nowrap",
        });
        el.appendChild(left);
        el.appendChild(tag);
      },
      { stepLabel, title, detail }
    );
  } catch {
    // Ignore on error/unloaded pages
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildVerificationPanelHtml(title, subtitle, rows) {
  const rowHtml = rows
    .map(
      (r) => \`
      <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-radius:10px;background:rgba(15,23,42,0.85);border:1px solid \${r.ok ? "rgba(34,197,94,0.35)" : "rgba(239,68,68,0.4)"};margin-bottom:10px;">
        <div>
          <div style="font-size:15px;font-weight:700;color:#f8fafc;">\${escapeHtml(r.label)}</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:3px;">\${escapeHtml(r.detail)}</div>
        </div>
        <span style="padding:5px 12px;border-radius:999px;font-size:12px;font-weight:700;background:\${r.ok ? "rgba(34,197,94,0.16)" : "rgba(239,68,68,0.18)"};color:\${r.ok ? "#4ade80" : "#f87171"};">
          \${escapeHtml(r.badge)}
        </span>
      </div>\`
    )
    .join("");

  return \`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>\${escapeHtml(title)}</title></head>
<body style="margin:0;min-height:100vh;background:radial-gradient(circle at top,#0f172a,#020617);color:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,sans-serif;display:flex;align-items:center;justify-content:center;padding:32px;box-sizing:border-box;">
  <div style="width:100%;max-width:760px;background:rgba(15,23,42,0.72);border:1px solid rgba(56,189,248,0.3);border-radius:18px;padding:28px 32px;box-shadow:0 24px 60px rgba(0,0,0,0.5);">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;color:#38bdf8;margin-bottom:8px;">SHOMER LIVE DNS VERIFICATION (127.0.0.1:53)</div>
    <h1 style="margin:0 0 8px;font-size:24px;font-weight:800;">\${escapeHtml(title)}</h1>
    <p style="margin:0 0 22px;font-size:14px;color:#94a3b8;">\${escapeHtml(subtitle)}</p>
    \${rowHtml}
  </div>
</body>
</html>\`;
}

async function moveVideoOut(videoObj, destPath) {
  const srcPath = await videoObj.path();
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(srcPath, destPath);
  const sizeKb = (fs.statSync(destPath).size / 1024).toFixed(1);
  console.log(\`[Container] Saved video -> \${destPath} (\${sizeKb} KB)\`);
}

async function main() {
  const pw = await loadPlaywright();

  // 1. Register a fresh Personal Account & create a pairing code on Shomer server
  const ts = Date.now();
  const personalEmail = \`docker-personal-\${ts}@shomer.test\`;
  const personalPassword = "StrongPassword2026!";

  console.log("[Container] 1. Registering Personal Account on", SERVER_URL);
  const regRes = await fetch(\`\${SERVER_URL}/api/auth\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "register",
      accountType: "personal",
      name: "Docker Personal User",
      email: personalEmail,
      password: personalPassword,
    }),
  });
  assert(regRes.ok, \`Personal account registration failed: HTTP \${regRes.status}\`);
  const personalCookie = (regRes.headers.get("set-cookie") || "").split(";")[0];
  assert(personalCookie.startsWith("shomer_session="), "Missing shomer_session cookie");

  console.log("[Container] 2. Creating Isolated Docker Desktop pairing code...");
  const pairRes = await fetch(\`\${SERVER_URL}/api/devices\`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: personalCookie },
    body: JSON.stringify({
      name: "Isolated Docker Desktop",
      platform: "linux",
    }),
  });
  assert(pairRes.ok, \`Create pairing code failed: HTTP \${pairRes.status}\`);
  const { pairing } = await pairRes.json();
  assert(pairing?.code, "Missing SHMR-XXXX pairing code");
  console.log(\`[Container]    Pairing code: \${pairing.code}\`);

  // Pair shomer-agent.cjs
  const pairOut = execFileSync(
    "node",
    [AGENT_SCRIPT, "pair", "--code", pairing.code, "--server", SERVER_URL],
    { encoding: "utf8" }
  );
  console.log("[Container]    " + pairOut.trim().replace(/\\n/g, "\\n[Container]    "));

  // Prevent DNS recursion loop for upstream DoH host before switching /etc/resolv.conf
  const hostsContent = fs.readFileSync("/etc/hosts", "utf8");
  if (!hostsContent.includes("family.cloudflare-dns.com")) {
    fs.appendFileSync("/etc/hosts", "\\n1.1.1.3 family.cloudflare-dns.com\\n");
  }

  // Start shomer-agent.cjs on 127.0.0.1:53 inside container
  console.log("[Container] 3. Starting shomer-agent.cjs on 127.0.0.1:53 & locking container /etc/resolv.conf...");
  const agentProc = spawn("node", [AGENT_SCRIPT, "start", "--port", "53"], {
    env: { ...process.env, SHOMER_POLL_MS: "1500" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  agentProc.stdout.on("data", (d) => process.stdout.write(\`[Agent] \${d}\`));
  agentProc.stderr.on("data", (d) => process.stderr.write(\`[Agent:err] \${d}\`));

  await waitForLocalDns();
  // Container-local DNS lock (100% isolated from host)
  fs.writeFileSync("/etc/resolv.conf", "nameserver 127.0.0.1\\noptions ndots:0\\n", "utf8");
  console.log("[Container]    /etc/resolv.conf locked to 127.0.0.1 (isolated inside Docker)");

  const browser = await pw.chromium.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-features=DnsOverHttps",
    ],
  });

  try {
    // =========================================================================
    // VIDEO 1: Desktop E2E (1280x720)
    // =========================================================================
    console.log("[Container] 4. Recording Video 1: shomer-desktop-e2e.webm (1280x720)...");
    const desktopCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      colorScheme: "dark",
      locale: "he-IL",
      recordVideo: {
        dir: path.join(WORK_DIR, "raw-desktop"),
        size: { width: 1280, height: 720 },
      },
    });
    const page = await desktopCtx.newPage();
    const desktopVideo = page.video();

    // 4a. Landing page (Dark mode, Hebrew RTL)
    await page.goto(SERVER_URL, { waitUntil: "networkidle", timeout: 30000 });
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      document.documentElement.setAttribute("data-theme", "dark");
    });
    await injectStepBanner(
      page,
      "STEP 1/6",
      "Shomer Landing Page — Dark Mode (Hebrew RTL)",
      "Running inside isolated Docker container with local DNS 127.0.0.1:53 active"
    );
    await sleep(1600);
    await page.evaluate(() => window.scrollBy({ top: 420, behavior: "smooth" }));
    await sleep(1200);

    // 4b. Navigate to /dashboard and log in as the newly created Personal Account
    await page.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "networkidle", timeout: 30000 });
    await injectStepBanner(
      page,
      "STEP 2/6",
      "Dashboard Login — Personal Account",
      \`Signing in as \${personalEmail}\`
    );
    await page.locator('input[type="email"]').fill(personalEmail);
    await page.locator('input[type="password"]').fill(personalPassword);
    await sleep(600);
    await page.locator('form button[type="submit"]').click();
    await page.waitForSelector('text="Isolated Docker Desktop"', { timeout: 20000 });
    await injectStepBanner(
      page,
      "STEP 2/6",
      "Personal Account Synced — Isolated Docker Desktop Live",
      "Paired via SHMR-XXXX code; Kosher policy active on 127.0.0.1:53"
    );
    await sleep(1800);

    // 4c. Real Chromium navigation attempts to youtube.com and tiktok.com under Kosher policy
    let ytError = "Blocked";
    try {
      await page.goto("http://youtube.com", { timeout: 7000, waitUntil: "domcontentloaded" });
    } catch (err) {
      ytError = String(err.message || err).split("\\n")[0];
    }
    let ttError = "Blocked";
    try {
      await page.goto("http://tiktok.com", { timeout: 7000, waitUntil: "domcontentloaded" });
    } catch (err) {
      ttError = String(err.message || err).split("\\n")[0];
    }
    await sleep(900);

    const ytDnsKosher = await resolveViaLocalDns("youtube.com");
    const ttDnsKosher = await resolveViaLocalDns("tiktok.com");
    assert(Array.isArray(ytDnsKosher) && ytDnsKosher[0] === "0.0.0.0", \`Expected youtube.com -> 0.0.0.0, got \${JSON.stringify(ytDnsKosher)}\`);
    assert(Array.isArray(ttDnsKosher) && ttDnsKosher[0] === "0.0.0.0", \`Expected tiktok.com -> 0.0.0.0, got \${JSON.stringify(ttDnsKosher)}\`);

    const kosherPanelHtml = buildVerificationPanelHtml(
      "Kosher Policy — Real Chromium & DNS Block Verified",
      "Shomer's local DNS (127.0.0.1:53) sinkholed restricted media domains to 0.0.0.0 before any packet left the container.",
      [
        {
          label: "http://youtube.com",
          detail: \`Chromium: \${ytError} | Local DNS 127.0.0.1:53 -> \${ytDnsKosher.join(", ")}\`,
          badge: "BLOCKED (0.0.0.0)",
          ok: false,
        },
        {
          label: "http://tiktok.com",
          detail: \`Chromium: \${ttError} | Local DNS 127.0.0.1:53 -> \${ttDnsKosher.join(", ")}\`,
          badge: "BLOCKED (0.0.0.0)",
          ok: false,
        },
      ]
    );
    await page.goto("data:text/html;charset=utf-8," + encodeURIComponent(kosherPanelHtml), {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });
    await injectStepBanner(
      page,
      "STEP 3/6",
      "Real DNS Sinkhole Verified (youtube.com & tiktok.com -> 0.0.0.0)",
      "Chromium navigation blocked natively by container's /etc/resolv.conf -> 127.0.0.1"
    );
    await sleep(2400);

    // 4d. Open https://www.wikipedia.org — allowed site loads live through Shomer DNS
    const wikiDns = await resolveViaLocalDns("www.wikipedia.org");
    assert(
      Array.isArray(wikiDns) && wikiDns.length > 0 && wikiDns[0] !== "0.0.0.0",
      \`Expected www.wikipedia.org real IP, got \${JSON.stringify(wikiDns)}\`
    );
    await page.goto("https://www.wikipedia.org", { waitUntil: "domcontentloaded", timeout: 25000 });
    await injectStepBanner(
      page,
      "STEP 4/6",
      "Allowed Site Loads Cleanly — https://www.wikipedia.org",
      \`Resolved via Shomer local DNS (127.0.0.1:53) -> \${wikiDns[0]}\`
    );
    await sleep(2200);

    // 4e. Return to /dashboard, toggle Personal -> Family, switch policy kosher -> basic
    await page.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForSelector('text="Isolated Docker Desktop"', { timeout: 15000 });
    await injectStepBanner(
      page,
      "STEP 5/6",
      "Switching Account (Personal -> Family) & Policy (Kosher -> Basic)",
      "Updating live in the Dashboard and waiting ~3.5s for agent hot-reload..."
    );

    // Toggle Personal -> Family in UI if button is present
    const switchToFamilyBtn = page.locator("button", {
      hasText: /עבור למשפחתי|Switch to Family/,
    });
    if ((await switchToFamilyBtn.count()) > 0) {
      await switchToFamilyBtn.first().click();
      await sleep(900);
    }

    // Select "Basic" policy in UI if visible, and ensure blockGoogleImages=false so youtube.com unblocks
    const basicBtn = page.locator("button", {
      hasText: /הגנה בסיסית|Essential Safety/,
    });
    if ((await basicBtn.count()) > 0) {
      await basicBtn.first().click();
      await sleep(500);
    }

    // Also persist level="basic" & blockGoogleImages=false via the authenticated session so hot-reload is deterministic
    const devListRes = await page.evaluate(async () => {
      const r = await fetch("/api/devices");
      return r.json();
    });
    const desktopDeviceId = devListRes?.devices?.[0]?.id;
    assert(desktopDeviceId, "Could not locate Isolated Docker Desktop device ID");

    const patchOk = await page.evaluate(async (id) => {
      const r = await fetch(\`/api/devices/\${id}\`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patch: { level: "basic", blockGoogleImages: false } }),
      });
      return r.ok;
    }, desktopDeviceId);
    assert(patchOk, "Failed to PATCH device policy to basic");

    await page.reload({ waitUntil: "networkidle" });
    await sleep(3600);

    // Verify youtube.com now resolves to real IP while pornhub.com remains blocked at 0.0.0.0
    const ytDnsBasic = await resolveViaLocalDns("youtube.com");
    const phDnsBasic = await resolveViaLocalDns("pornhub.com");
    console.log("[Container]    After Basic hot-reload -> youtube.com:", ytDnsBasic, "| pornhub.com:", phDnsBasic);

    assert(
      Array.isArray(ytDnsBasic) && ytDnsBasic.length > 0 && ytDnsBasic[0] !== "0.0.0.0",
      \`Expected youtube.com real IP after Basic policy, got \${JSON.stringify(ytDnsBasic)}\`
    );
    assert(
      Array.isArray(phDnsBasic) && phDnsBasic[0] === "0.0.0.0",
      \`Expected pornhub.com STILL blocked (0.0.0.0), got \${JSON.stringify(phDnsBasic)}\`
    );

    const basicPanelHtml = buildVerificationPanelHtml(
      "Hot-Reload Sync Verified — Basic Policy + Family Account",
      "shomer-agent.cjs automatically synced the updated policy within 3.5s without restarting.",
      [
        {
          label: "youtube.com (Unblocked under Basic)",
          detail: \`Local DNS 127.0.0.1:53 -> \${ytDnsBasic[0]}\`,
          badge: \`ALLOWED (\${ytDnsBasic[0]})\`,
          ok: true,
        },
        {
          label: "pornhub.com (Always Locked)",
          detail: \`Local DNS 127.0.0.1:53 -> \${phDnsBasic[0]}\`,
          badge: "STILL BLOCKED (0.0.0.0)",
          ok: false,
        },
      ]
    );
    await page.goto("data:text/html;charset=utf-8," + encodeURIComponent(basicPanelHtml), {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });
    await injectStepBanner(
      page,
      "STEP 6/6",
      "Desktop E2E Complete — Live Hot-Reload Confirmed",
      \`youtube.com -> \${ytDnsBasic[0]} | pornhub.com -> 0.0.0.0\`
    );
    await sleep(2400);

    await desktopCtx.close();
    await moveVideoOut(desktopVideo, path.join(WORK_DIR, "shomer-desktop-e2e.webm"));

    // =========================================================================
    // VIDEO 2: Mobile E2E (390x844)
    // =========================================================================
    console.log("[Container] 5. Recording Video 2: shomer-mobile-e2e.webm (390x844)...");
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      colorScheme: "dark",
      locale: "he-IL",
      recordVideo: {
        dir: path.join(WORK_DIR, "raw-mobile"),
        size: { width: 390, height: 844 },
      },
    });
    const mPage = await mobileCtx.newPage();
    const mobileVideo = mPage.video();

    // 5a. Mobile Landing Page — Hero -> Comparison -> Platforms
    await mPage.goto(SERVER_URL, { waitUntil: "networkidle", timeout: 30000 });
    await mPage.evaluate(() => {
      document.documentElement.classList.add("dark");
      document.documentElement.setAttribute("data-theme", "dark");
    });
    await injectStepBanner(
      mPage,
      "MOBILE 1/4",
      "Shomer Mobile (390x844) — Hero",
      "Scrolling through Hero, Comparison & Platforms"
    );
    await sleep(1200);
    for (const y of [700, 1500, 2300]) {
      await mPage.evaluate((top) => window.scrollTo({ top, behavior: "smooth" }), y);
      await sleep(1000);
    }

    // 5b. Navigate to /dashboard & register a Family Account
    const familyEmail = \`docker-family-\${Date.now()}@shomer.test\`;
    const familyPassword = "StrongPassword2026!";

    await mPage.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "networkidle", timeout: 30000 });
    await injectStepBanner(
      mPage,
      "MOBILE 2/4",
      "Registering Family Account",
      familyEmail
    );

    // Switch AuthGate to Register mode
    const switchToRegister = mPage.locator("button", {
      hasText: /צור חשבון בחינם|Create a free account/i,
    });
    if ((await switchToRegister.count()) > 0) {
      await switchToRegister.first().click();
      await sleep(500);
    }

    // Select Family Account radio button if present
    const familyRadio = mPage.locator('button[role="radio"]', {
      hasText: /חשבון משפחתי|Family Account/,
    });
    if ((await familyRadio.count()) > 0) {
      await familyRadio.first().click();
      await sleep(400);
    }

    const nameInput = mPage.locator('input[type="text"]');
    if ((await nameInput.count()) > 0) {
      await nameInput.first().fill("Docker Mobile Family");
    }
    await mPage.locator('input[type="email"]').fill(familyEmail);
    await mPage.locator('input[type="password"]').fill(familyPassword);
    await sleep(500);
    await mPage.locator('form button[type="submit"]').click();
    await mPage.waitForSelector('text="Docker Mobile Family"', { timeout: 20000 });
    await sleep(1000);

    // 5c. Create an iPhone & Android device and verify iOS profile + Android policy return HTTP 200
    await injectStepBanner(
      mPage,
      "MOBILE 3/4",
      "Creating iPhone & Android Devices + Verifying Profiles",
      "Checking /api/ios/profile/[id] and /api/android/policy/[id] live..."
    );

    const mobileVerify = await mPage.evaluate(async () => {
      const createDev = async (name, platform) => {
        const res = await fetch("/api/devices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, platform, pairImmediately: true }),
        });
        const data = await res.json();
        return { ok: res.ok, status: res.status, device: data.device };
      };

      const ios = await createDev("Family iPhone 16", "ios");
      const android = await createDev("Family Pixel 9", "android");

      const iosProfileRes = await fetch(\`/api/ios/profile/\${ios.device.id}\`);
      const iosText = await iosProfileRes.text();

      const androidPolicyRes = await fetch(\`/api/android/policy/\${android.device.id}\`);
      const androidText = await androidPolicyRes.text();

      return {
        iosId: ios.device.id,
        androidId: android.device.id,
        iosStatus: iosProfileRes.status,
        iosBytes: iosText.length,
        iosIsPlist: iosText.includes("<plist"),
        androidStatus: androidPolicyRes.status,
        androidBytes: androidText.length,
      };
    });

    console.log("[Container]    Mobile profile verification:", JSON.stringify(mobileVerify));
    assert(mobileVerify.iosStatus === 200, \`Expected iOS profile HTTP 200, got \${mobileVerify.iosStatus}\`);
    assert(mobileVerify.iosIsPlist, "Expected valid Apple .mobileconfig plist XML");
    assert(mobileVerify.androidStatus === 200, \`Expected Android policy HTTP 200, got \${mobileVerify.androidStatus}\`);

    await mPage.reload({ waitUntil: "networkidle" });
    await mPage.waitForSelector('text="Family iPhone 16"', { timeout: 15000 });
    await injectStepBanner(
      mPage,
      "MOBILE 4/4",
      "iOS Profile & Android Policy Verified (HTTP 200)",
      \`/api/ios/profile/\${mobileVerify.iosId} (200) | /api/android/policy/\${mobileVerify.androidId} (200)\`
    );
    await sleep(2200);

    await mobileCtx.close();
    await moveVideoOut(mobileVideo, path.join(WORK_DIR, "shomer-mobile-e2e.webm"));
  } finally {
    await browser.close();
    agentProc.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error("[Container] FAILED:", err);
  process.exit(1);
});
`;
}

async function main() {
  const hostUrl = (process.env.SHOMER_TEST_URL || DEFAULT_HOST_URL).trim().replace(/\/$/, "");
  const containerUrl = (process.env.SHOMER_CONTAINER_URL || toContainerUrl(hostUrl))
    .trim()
    .replace(/\/$/, "");

  console.log("=========================================================");
  console.log("  SHOMER — Isolated Docker Visual E2E Video Lab");
  console.log("=========================================================");
  console.log(`  Host URL:       ${hostUrl}`);
  console.log(`  Container URL:  ${containerUrl}`);
  console.log(`  Docker Image:   ${PLAYWRIGHT_IMAGE}`);
  console.log(`  Video Output:   ${VIDEO_OUT_DIR}`);

  try {
    await assertReachable(hostUrl);
    fs.mkdirSync(VIDEO_OUT_DIR, { recursive: true });

    const runnerPath = path.join(TEMP_WORK_DIR, "e2e-runner.mjs");
    fs.writeFileSync(runnerPath, buildContainerRunnerScript(), "utf8");

    console.log("\n1. Starting ephemeral Playwright+Chromium Docker container...");
    docker([
      "run",
      "-d",
      "--name",
      CONTAINER_NAME,
      "--add-host=host.docker.internal:host-gateway",
      "-v",
      `${AGENT_DIR}:/shomer:ro`,
      "-v",
      `${TEMP_WORK_DIR}:/work`,
      "-e",
      `SHOMER_CONTAINER_URL=${containerUrl}`,
      PLAYWRIGHT_IMAGE,
      "sleep",
      "600",
    ]);
    containerStarted = true;

    console.log("2. Running live Visual E2E + DNS enforcement inside container...");
    docker(["exec", CONTAINER_NAME, "node", "/work/e2e-runner.mjs"], { inherit: true });

    console.log("\n3. Copying recorded videos to output directory...");
    const videos = ["shomer-desktop-e2e.webm", "shomer-mobile-e2e.webm"];
    for (const filename of videos) {
      const src = path.join(TEMP_WORK_DIR, filename);
      const dst = path.join(VIDEO_OUT_DIR, filename);
      if (!fs.existsSync(src)) {
        throw new Error(`Expected recorded video not found: ${src}`);
      }
      fs.copyFileSync(src, dst);
      const kb = (fs.statSync(dst).size / 1024).toFixed(1);
      console.log(`   ✅ ${dst} (${kb} KB)`);
    }

    console.log("\n✅ VISUAL DOCKER E2E COMPLETED — 0 host OS changes made!");
  } finally {
    console.log("🧹 Cleaning up ephemeral container & temp files...");
    cleanup();
  }
}

main().catch((err) => {
  console.error("\n❌ VISUAL DOCKER E2E FAILED:", err.message);
  process.exit(1);
});
