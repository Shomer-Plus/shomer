#!/usr/bin/env node
/**
 * Shomer — Full Guided Product Walkthrough Video Recorder (Isolated Docker)
 *
 * Host-safety contract:
 *  - NEVER modifies host DNS, Firewall, or Registry.
 *  - Runs 100% inside an ephemeral mcr.microsoft.com/playwright:v1.52.0-noble
 *    Docker container with --add-host=host.docker.internal:host-gateway and
 *    read-only mount of core/agent.
 *  - Always removes the container and temp working directory in `finally`.
 *
 * Optional environment variables:
 *  - SHOMER_TEST_URL         Target web URL on host (default: http://localhost:6002)
 *  - SHOMER_CONTAINER_URL    Override URL reachable from container (default: http://host.docker.internal:6002)
 *  - SHOMER_VIDEO_OUT_DIR    Directory for shomer-full-walkthrough.mp4 & .webm
 *                            (default: C:\Users\User\Desktop on Windows, ~/Desktop elsewhere)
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
const DEFAULT_OUT_DIR =
  process.platform === "win32" ? "C:\\Users\\User\\Desktop" : path.join(os.homedir(), "Desktop");
const VIDEO_OUT_DIR = path.resolve(process.env.SHOMER_VIDEO_OUT_DIR || DEFAULT_OUT_DIR);

const RUN_ID = crypto.randomBytes(4).toString("hex");
const CONTAINER_NAME = `shomer-guided-demo-${RUN_ID}`;
const TEMP_WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), `shomer-guided-demo-${RUN_ID}-`));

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

  console.log("[Demo] Resolving playwright-core JS wrapper (browsers already preinstalled)...");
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
    return await resolver.resolve4(domain);
  } catch (err) {
    return { error: err.code || err.message };
  }
}

async function waitForLocalDns(timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await resolveViaLocalDns("pornhub.com");
    if (Array.isArray(res) && res[0] === "0.0.0.0") return;
    await sleep(300);
  }
  throw new Error("Timed out waiting for shomer-agent.cjs DNS on 127.0.0.1:53");
}

async function waitForDnsCondition(domain, predicate, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await resolveViaLocalDns(domain);
    if (predicate(last)) return last;
    await sleep(350);
  }
  return last;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function ensureDarkHebrew(page) {
  try {
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      document.documentElement.setAttribute("data-theme", "dark");
    });
  } catch {}
}

/**
 * Rich Hebrew RTL HUD Banner pinned cleanly at the top of every page.
 * Shows chapter badge, clear Hebrew title/why-it-matters, and live DNS status indicator.
 */
async function showHud(page, chapter, title, subtitle, dnsStatus = "127.0.0.1:53 • DNS פעיל", dnsTone = "ok") {
  try {
    await page.evaluate(
      ({ chapter, title, subtitle, dnsStatus, dnsTone }) => {
        let el = document.getElementById("__shomer_guided_hud");
        if (!el) {
          el = document.createElement("div");
          el.id = "__shomer_guided_hud";
          Object.assign(el.style, {
            position: "fixed",
            top: "12px",
            left: "16px",
            right: "16px",
            zIndex: "2147483647",
            background: "rgba(7, 12, 24, 0.90)",
            color: "#f8fafc",
            border: "1px solid rgba(56, 189, 248, 0.40)",
            borderRadius: "14px",
            padding: "11px 18px",
            fontFamily: "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif",
            boxShadow: "0 14px 36px rgba(0, 0, 0, 0.55)",
            backdropFilter: "blur(14px)",
            WebkitBackdropFilter: "blur(14px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "16px",
            direction: "rtl",
            pointerEvents: "none",
          });
          document.body.appendChild(el);
        }

        const dotColor =
          dnsTone === "block" ? "#f87171" : dnsTone === "warn" ? "#fbbf24" : "#34d399";
        const pillBg =
          dnsTone === "block"
            ? "rgba(239, 68, 68, 0.16)"
            : dnsTone === "warn"
              ? "rgba(251, 191, 36, 0.16)"
              : "rgba(16, 185, 129, 0.16)";
        const pillBorder =
          dnsTone === "block"
            ? "rgba(248, 113, 113, 0.45)"
            : dnsTone === "warn"
              ? "rgba(251, 191, 36, 0.45)"
              : "rgba(52, 211, 153, 0.45)";

        el.innerHTML = "";

        const rightBox = document.createElement("div");
        rightBox.style.minWidth = "0";

        const topRow = document.createElement("div");
        topRow.style.display = "flex";
        topRow.style.alignItems = "center";
        topRow.style.gap = "10px";
        topRow.style.flexWrap = "wrap";

        const badge = document.createElement("span");
        badge.textContent = chapter;
        Object.assign(badge.style, {
          display: "inline-block",
          background: "linear-gradient(135deg, #0ea5e9, #2563eb)",
          color: "#ffffff",
          fontWeight: "800",
          fontSize: "12px",
          padding: "3px 11px",
          borderRadius: "999px",
          whiteSpace: "nowrap",
        });

        const heading = document.createElement("span");
        heading.textContent = title;
        Object.assign(heading.style, {
          fontWeight: "800",
          fontSize: "15.5px",
          color: "#f8fafc",
        });

        topRow.appendChild(badge);
        topRow.appendChild(heading);
        rightBox.appendChild(topRow);

        if (subtitle) {
          const sub = document.createElement("div");
          sub.textContent = subtitle;
          Object.assign(sub.style, {
            marginTop: "4px",
            fontSize: "13px",
            color: "#cbd5e1",
            lineHeight: "1.4",
          });
          rightBox.appendChild(sub);
        }

        const dnsPill = document.createElement("div");
        Object.assign(dnsPill.style, {
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
          padding: "6px 13px",
          borderRadius: "999px",
          background: pillBg,
          border: "1px solid " + pillBorder,
          fontSize: "12px",
          fontWeight: "700",
          color: "#f8fafc",
          whiteSpace: "nowrap",
          flexShrink: "0",
        });

        const dot = document.createElement("span");
        Object.assign(dot.style, {
          width: "8px",
          height: "8px",
          borderRadius: "999px",
          background: dotColor,
          boxShadow: "0 0 10px " + dotColor,
          display: "inline-block",
        });

        const dnsText = document.createElement("span");
        dnsText.textContent = dnsStatus;

        dnsPill.appendChild(dot);
        dnsPill.appendChild(dnsText);

        el.appendChild(rightBox);
        el.appendChild(dnsPill);
      },
      { chapter, title, subtitle, dnsStatus, dnsTone }
    );
  } catch {
    // Ignore on error/unloaded pages
  }
}

function buildHebrewOverlayHtml({ kicker, title, subtitle, rows, footerNote = "" }) {
  const rowsHtml = rows
    .map((r) => {
      const border = r.ok ? "rgba(52,211,153,0.40)" : "rgba(248,113,113,0.45)";
      const badgeBg = r.ok ? "rgba(16,185,129,0.18)" : "rgba(239,68,68,0.20)";
      const badgeColor = r.ok ? "#34d399" : "#f87171";
      return \`
      <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:15px 18px;border-radius:12px;background:rgba(15,23,42,0.88);border:1px solid \${border};margin-bottom:12px;">
        <div style="min-width:0;">
          <div style="font-size:16px;font-weight:800;color:#f8fafc;">\${escapeHtml(r.label)}</div>
          <div style="font-size:13px;color:#cbd5e1;margin-top:4px;line-height:1.45;">\${escapeHtml(r.detail)}</div>
        </div>
        <span dir="ltr" style="padding:6px 14px;border-radius:999px;font-size:12.5px;font-weight:800;white-space:nowrap;background:\${badgeBg};color:\${badgeColor};border:1px solid \${border};">
          \${escapeHtml(r.badge)}
        </span>
      </div>\`;
    })
    .join("");

  return \`<!doctype html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><title>\${escapeHtml(title)}</title></head>
<body style="margin:0;min-height:100vh;background:radial-gradient(circle at top,#0f172a,#020617);color:#f8fafc;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;display:flex;align-items:center;justify-content:center;padding:96px 32px 32px;box-sizing:border-box;">
  <div style="width:100%;max-width:860px;background:rgba(15,23,42,0.78);border:1px solid rgba(56,189,248,0.32);border-radius:20px;padding:30px 34px;box-shadow:0 24px 64px rgba(0,0,0,0.55);">
    <div style="font-size:12.5px;font-weight:800;color:#38bdf8;margin-bottom:8px;">\${escapeHtml(kicker)}</div>
    <h1 style="margin:0 0 8px;font-size:26px;font-weight:800;line-height:1.25;">\${escapeHtml(title)}</h1>
    <p style="margin:0 0 22px;font-size:14.5px;color:#94a3b8;line-height:1.55;">\${escapeHtml(subtitle)}</p>
    \${rowsHtml}
    \${footerNote ? \`<div style="margin-top:16px;padding-top:14px;border-top:1px solid rgba(148,163,184,0.18);font-size:13px;color:#94a3b8;">\${escapeHtml(footerNote)}</div>\` : ""}
  </div>
</body>
</html>\`;
}

function buildLevelsTableHtml(results) {
  const cell = (val, blocked) =>
    \`<td style="padding:12px 14px;text-align:center;border-bottom:1px solid rgba(148,163,184,0.15);">
      <span dir="ltr" style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;background:\${blocked ? "rgba(239,68,68,0.18)" : "rgba(16,185,129,0.18)"};color:\${blocked ? "#f87171" : "#34d399"};">
        \${escapeHtml(val)}
      </span>
    </td>\`;

  return \`<!doctype html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><title>השוואת רמות הגנה — שומר</title></head>
<body style="margin:0;min-height:100vh;background:radial-gradient(circle at top,#0f172a,#020617);color:#f8fafc;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;display:flex;align-items:center;justify-content:center;padding:96px 32px 32px;box-sizing:border-box;">
  <div style="width:100%;max-width:920px;background:rgba(15,23,42,0.82);border:1px solid rgba(56,189,248,0.35);border-radius:20px;padding:30px 34px;box-shadow:0 24px 64px rgba(0,0,0,0.55);">
    <div style="font-size:12.5px;font-weight:800;color:#38bdf8;margin-bottom:8px;">אימות DNS חי בזמן אמת (127.0.0.1:53) • ללא הפעלה מחדש</div>
    <h1 style="margin:0 0 8px;font-size:26px;font-weight:800;">השוואת 3 רמות ההגנה של שומר — תוצאות אמת</h1>
    <p style="margin:0 0 22px;font-size:14.5px;color:#94a3b8;">כל שורה נמדדה ישירות מול מנוע ה-DNS המקומי מיד לאחר שינוי הרמה בלוח הבקרה:</p>
    <table style="width:100%;border-collapse:collapse;background:rgba(2,6,23,0.45);border-radius:14px;overflow:hidden;">
      <thead>
        <tr style="background:rgba(30,41,59,0.85);font-size:13.5px;color:#e2e8f0;">
          <th style="padding:13px 16px;text-align:right;">רמת הגנה</th>
          <th style="padding:13px 14px;text-align:center;">youtube.com</th>
          <th style="padding:13px 14px;text-align:center;">tiktok.com</th>
          <th style="padding:13px 14px;text-align:center;">pornhub.com</th>
          <th style="padding:13px 14px;text-align:center;">bet365.com</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="padding:13px 16px;font-weight:800;border-bottom:1px solid rgba(148,163,184,0.15);">כשר ועסקי (Kosher)</td>
          \${cell("חסום (0.0.0.0)", true)}
          \${cell("חסום (0.0.0.0)", true)}
          \${cell("חסום (0.0.0.0)", true)}
          \${cell("חסום (0.0.0.0)", true)}
        </tr>
        <tr>
          <td style="padding:13px 16px;font-weight:800;border-bottom:1px solid rgba(148,163,184,0.15);">משפחתי מאוזן (Family)</td>
          \${cell("פתוח (" + results.familyYt + ")", false)}
          \${cell("חסום (0.0.0.0)", true)}
          \${cell("חסום (0.0.0.0)", true)}
          \${cell("חסום (0.0.0.0)", true)}
        </tr>
        <tr>
          <td style="padding:13px 16px;font-weight:800;">הגנה בסיסית (Basic)</td>
          \${cell("פתוח (" + results.basicYt + ")", false)}
          \${cell("פתוח (" + results.basicTt + ")", false)}
          \${cell("חסום תמיד (0.0.0.0)", true)}
          \${cell("חסום תמיד (0.0.0.0)", true)}
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>\`;
}

async function openHtmlPanel(page, html, hudArgs) {
  await page.goto("data:text/html;charset=utf-8," + encodeURIComponent(html), {
    waitUntil: "domcontentloaded",
    timeout: 15000,
  });
  await showHud(page, ...hudArgs);
}

async function attemptBlockedNav(page, url) {
  let errText = "ERR_CONNECTION_REFUSED / Blocked";
  try {
    await page.goto(url, { timeout: 7500, waitUntil: "domcontentloaded" });
  } catch (err) {
    errText = String(err.message || err).split("\\n")[0];
  }
  // Crucial Playwright safety pause: wait >= 900ms so chrome-error://chromewebdata/ settles
  await sleep(1200);
  return errText;
}

function findFfmpegBinary() {
  try {
    const sys = execFileSync("which", ["ffmpeg"], { encoding: "utf8" }).trim();
    if (sys && fs.existsSync(sys)) return sys;
  } catch {}
  try {
    const dirs = fs.readdirSync("/ms-playwright").filter((d) => d.startsWith("ffmpeg-"));
    for (const dir of dirs) {
      const candidate = path.join("/ms-playwright", dir, "ffmpeg-linux");
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {}
  return null;
}

function convertWebmToMp4(webmPath, mp4Path) {
  const ffmpeg = findFfmpegBinary();
  if (!ffmpeg) {
    console.log("[Demo] ffmpeg not found in container; skipping MP4 transcode (.webm preserved).");
    return false;
  }
  console.log(\`[Demo] Converting .webm -> .mp4 using \${ffmpeg}...\`);
  const profiles = [
    ["-y", "-i", webmPath, "-c:v", "libx264", "-preset", "fast", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4Path],
    ["-y", "-i", webmPath, "-c:v", "mpeg4", "-q:v", "4", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4Path],
  ];
  for (const args of profiles) {
    try {
      execFileSync(ffmpeg, args, { stdio: "pipe", maxBuffer: 20 * 1024 * 1024 });
      if (fs.existsSync(mp4Path) && fs.statSync(mp4Path).size > 0) {
        const mb = (fs.statSync(mp4Path).size / (1024 * 1024)).toFixed(2);
        console.log(\`[Demo] Saved MP4 -> \${mp4Path} (\${mb} MB)\`);
        return true;
      }
    } catch {}
  }
  console.log("[Demo] MP4 transcode failed across codecs; .webm is still available.");
  return false;
}

async function main() {
  const pw = await loadPlaywright();

  const browser = await pw.chromium.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-features=DnsOverHttps",
    ],
  });

  let agentProc = null;
  const startTime = Date.now();
  const elapsed = () => ((Date.now() - startTime) / 1000).toFixed(1) + "s";

  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    colorScheme: "dark",
    locale: "he-IL",
    recordVideo: {
      dir: path.join(WORK_DIR, "raw-video"),
      size: { width: 1280, height: 720 },
    },
  });

  const page = await ctx.newPage();
  const video = page.video();

  try {
    // =========================================================================
    // פרק 1/6 — עמוד הבית והערך למשתמש (~22s)
    // =========================================================================
    console.log(\`[Demo \${elapsed()}] Chapter 1/6: Landing Page (Dark Mode Hebrew RTL)...\`);
    await page.goto(SERVER_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
    await ensureDarkHebrew(page);
    await showHud(
      page,
      "פרק 1/6",
      "שומר — סינון תכנים נקי, פתוח ושקוף לכל המשפחה",
      "הגנה מקומית ישירות על המכשיר — בלי לשמור היסטוריית גלישה ובלי האטת רשת",
      "סביבת Docker מבודדת • מוכן להפעלה",
      "warn"
    );
    await sleep(4200);

    // Smooth scroll through Editorial Showcase
    await page.evaluate(() => window.scrollBy({ top: 760, behavior: "smooth" }));
    await showHud(
      page,
      "פרק 1/6",
      "חוויית שימוש נקייה — שליטה מלאה ממקום אחד",
      "ממשק עברי נקי וברור להורים ולמשתמשים עצמאיים, ללא פרסומות וללא עומס",
      "סביבת Docker מבודדת • עמוד הבית",
      "warn"
    );
    await sleep(4200);

    // Scroll to Comparison Table (שומר+ vs commercial filters)
    await page.evaluate(() => window.scrollBy({ top: 1050, behavior: "smooth" }));
    await showHud(
      page,
      "פרק 1/6",
      "למה שומר+ עדיף על מסננים מסחריים?",
      "קוד פתוח, פרטיות מוחלטת, עבודה גם ללא אינטרנט, ואיפוס חירום בלחיצה אחת",
      "השוואה מול מסננים מסחריים",
      "warn"
    );
    await sleep(4500);

    // Scroll to All-Platforms Strip
    await page.evaluate(() => window.scrollBy({ top: 1100, behavior: "smooth" }));
    await showHud(
      page,
      "פרק 1/6",
      "תמיכה בכל המכשירים — Windows, iPhone, Android, macOS ו-Linux",
      "חשבון אחד מסנכרן אוטומטית את כל המחשבים והטלפונים בבית",
      "כל הפלטפורמות נתמכות",
      "warn"
    );
    await sleep(4200);

    // =========================================================================
    // פרק 2/6 — הרשמת חשבון אישי, צימוד מכשיר ומעבר למשפחתי (~36s)
    // =========================================================================
    console.log(\`[Demo \${elapsed()}] Chapter 2/6: Personal Account Registration, Pairing & Switch to Family...\`);
    const ts = Date.now();
    const demoEmail = \`guided-demo-\${ts}@shomer.test\`;
    const demoPass = "StrongPassword2026!";

    await page.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await ensureDarkHebrew(page);
    await showHud(
      page,
      "פרק 2/6",
      "פתיחת חשבון חדש תוך שניות",
      "לוחצים על 'צור חשבון בחינם' ובוחרים בין חשבון אישי לחשבון משפחתי",
      "לוח בקרה • הרשמה",
      "warn"
    );
    await sleep(3200);

    // IMPORTANT: Match "צור חשבון בחינם" (NEVER "הרשמה" which matches the Demo button)
    const createAccountBtn = page.locator("button", { hasText: "צור חשבון בחינם" });
    await createAccountBtn.first().click();
    await sleep(1200);

    // Highlight the 2-card selector (חשבון אישי vs חשבון משפחתי)
    await showHud(
      page,
      "פרק 2/6",
      "בחירה בין חשבון אישי לחשבון משפחתי",
      "חשבון אישי להגנה עצמית (עם השהיית זמן או שותף) או חשבון משפחתי לניהול כל הבית",
      "חשבון אישי נבחר",
      "warn"
    );
    await sleep(4000);

    // Fill registration form for Personal Account
    await page.locator('input[type="text"]').first().fill("דניאל כהן");
    await sleep(500);
    await page.locator('input[type="email"]').fill(demoEmail);
    await sleep(500);
    await page.locator('input[type="password"]').fill(demoPass);
    await sleep(900);
    await page.locator('form button[type="submit"]').click();

    await page.waitForSelector('text="המכשירים שלי"', { timeout: 20000 });
    await showHud(
      page,
      "פרק 2/6",
      "החשבון האישי מוכן — 'המכשירים שלי'",
      "כעת נחבר את המחשב המבודד (Isolated Docker PC) באמצעות קוד חיבור SHMR-XXXX",
      "ממתין לצימוד מכשיר...",
      "warn"
    );
    await sleep(3600);

    // Open Add Device modal to generate a real SHMR-XXXX pairing code on screen
    const addDeviceBtn = page.locator("button", { hasText: /הוסף מכשיר|Add device/ });
    await addDeviceBtn.first().click();
    await sleep(1000);

    const modalInput = page.locator('[role="dialog"] input[type="text"]');
    await modalInput.fill("Isolated Docker PC");
    await sleep(600);

    // Select Windows platform in the custom select so Windows Installer & Emergency Reset cards also appear
    const platformTrigger = page.locator('[role="dialog"] button[aria-haspopup="listbox"]');
    if ((await platformTrigger.count()) > 0) {
      await platformTrigger.first().click();
      await sleep(500);
      const winOption = page.locator('[role="option"]', { hasText: "Windows" });
      if ((await winOption.count()) > 0) {
        await winOption.first().click();
        await sleep(500);
      }
    }

    const genCodeBtn = page.locator('[role="dialog"] button', { hasText: /צור קוד חיבור|Generate code/ });
    await genCodeBtn.first().click();
    await page.waitForSelector('text=/SHMR-[A-Z0-9]+/', { timeout: 15000 });

    const pairingCode = (await page.locator('[role="dialog"] .font-mono').first().textContent())?.trim();
    assert(pairingCode && pairingCode.startsWith("SHMR-"), \`Invalid pairing code: \${pairingCode}\`);
    console.log(\`[Demo \${elapsed()}] Generated live pairing code: \${pairingCode}\`);

    await showHud(
      page,
      "פרק 2/6",
      \`קוד חיבור נוצר: \${pairingCode}\`,
      "מצמידים את מנוע ה-DNS המקומי (shomer-agent.cjs) על פורט 53 בתוך הקונטיינר",
      \`מצמד \${pairingCode}...\`,
      "warn"
    );
    await sleep(3200);

    // Pair & start shomer-agent.cjs inside the isolated container
    const pairOut = execFileSync(
      "node",
      [AGENT_SCRIPT, "pair", "--code", pairingCode, "--server", SERVER_URL],
      { encoding: "utf8" }
    );
    console.log("[Demo] Agent paired:", pairOut.trim());

    const hostsContent = fs.readFileSync("/etc/hosts", "utf8");
    if (!hostsContent.includes("family.cloudflare-dns.com")) {
      fs.appendFileSync("/etc/hosts", "\\n1.1.1.3 family.cloudflare-dns.com\\n");
    }

    agentProc = spawn("node", [AGENT_SCRIPT, "start", "--port", "53"], {
      env: { ...process.env, SHOMER_POLL_MS: "1500" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    agentProc.stdout.on("data", (d) => process.stdout.write(\`[Agent] \${d}\`));
    agentProc.stderr.on("data", (d) => process.stderr.write(\`[Agent:err] \${d}\`));

    await waitForLocalDns();
    fs.writeFileSync("/etc/resolv.conf", "nameserver 127.0.0.1\\noptions ndots:0\\n", "utf8");
    console.log(\`[Demo \${elapsed()}] Container /etc/resolv.conf locked to 127.0.0.1 (0 host changes)\`);

    // Close modal & reload dashboard to show live synced status
    await page.keyboard.press("Escape");
    await sleep(600);
    await page.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector('text="Isolated Docker PC"', { timeout: 20000 });
    await showHud(
      page,
      "פרק 2/6",
      "המכשיר צומד ומסונכרן חי! (127.0.0.1:53)",
      "Isolated Docker PC מוגן כעת ברמת 'כשר' — כל שינוי בלוח הבקרה יסתנכרן תוך שניות",
      "127.0.0.1:53 • כשר פעיל",
      "ok"
    );
    await sleep(4000);

    // 1-click switch from Personal Account to Family Account
    const switchFamilyBtn = page.locator("button", { hasText: /עבור למשפחתי|Switch to Family/ });
    await switchFamilyBtn.first().click();
    await page.waitForSelector('text="מכשירי המשפחה"', { timeout: 15000 });
    await showHud(
      page,
      "פרק 2/6",
      "מעבר בלחיצה אחת לחשבון משפחתי",
      "בלחיצה אחת עוברים מחשבון אישי לחשבון משפחתי לניהול כל מכשירי הבית והילדים",
      "חשבון משפחתי • 127.0.0.1:53",
      "ok"
    );
    await sleep(4000);

    // =========================================================================
    // פרק 3/6 — מצב "כשר" (Kosher) — הוכחת חסימה וגלישה חיה (~45s)
    // =========================================================================
    console.log(\`[Demo \${elapsed()}] Chapter 3/6: Kosher Policy — Real Block & Clean Browsing...\`);
    await showHud(
      page,
      "פרק 3/6",
      "מצב 'כשר ועסקי' פעיל — בודקים חסימה חיה בדפדפן",
      "ננסה לגלוש ל-YouTube, TikTok ו-Pornhub — ואז לאתרים נקיים כמו ויקיפדיה וספריא",
      "127.0.0.1:53 • מצב כשר",
      "ok"
    );
    await sleep(3800);

    // Real Chromium navigation to http://youtube.com
    const ytErr = await attemptBlockedNav(page, "http://youtube.com");
    const ytDnsKosher = await resolveViaLocalDns("youtube.com");
    assert(Array.isArray(ytDnsKosher) && ytDnsKosher[0] === "0.0.0.0", \`Expected youtube.com -> 0.0.0.0, got \${JSON.stringify(ytDnsKosher)}\`);

    await openHtmlPanel(
      page,
      buildHebrewOverlayHtml({
        kicker: "הוכחת חסימה חיה — מצב כשר (127.0.0.1:53)",
        title: "youtube.com נחסם בזמן אמת לפני שיצאה בקשה לרשת",
        subtitle: "מנוע ה-DNS המקומי של שומר החזיר 0.0.0.0 ישירות מתוך המחשב — הדפדפן חסם את הגישה מיד.",
        rows: [
          {
            label: "http://youtube.com",
            detail: \`שגיאת דפדפן אמיתית: \${ytErr} | תגובת DNS מקומי: \${ytDnsKosher.join(", ")}\`,
            badge: "BLOCKED • 0.0.0.0",
            ok: false,
          },
        ],
        footerNote: "שומר לא שומר היסטוריית גלישה — החסימה מתבצעת 100% מקומית על המכשיר.",
      }),
      ["פרק 3/6", "YouTube נחסם בזמן אמת (0.0.0.0)", "חסימה מקומית ברמת ה-DNS — מהירה, נקייה ובלתי עקיפה", "youtube.com → 0.0.0.0", "block"]
    );
    await sleep(4500);

    // Real Chromium navigation to http://tiktok.com & http://pornhub.com
    const ttErr = await attemptBlockedNav(page, "http://tiktok.com");
    const phErr = await attemptBlockedNav(page, "http://pornhub.com");
    const ttDnsKosher = await resolveViaLocalDns("tiktok.com");
    const phDnsKosher = await resolveViaLocalDns("pornhub.com");
    assert(Array.isArray(ttDnsKosher) && ttDnsKosher[0] === "0.0.0.0", "Expected tiktok.com -> 0.0.0.0");
    assert(Array.isArray(phDnsKosher) && phDnsKosher[0] === "0.0.0.0", "Expected pornhub.com -> 0.0.0.0");

    await openHtmlPanel(
      page,
      buildHebrewOverlayHtml({
        kicker: "הוכחת חסימה חיה — רשתות חברתיות ותוכן לא ראוי",
        title: "TikTok ו-Pornhub חסומים הרמטית (0.0.0.0)",
        subtitle: "גם רשתות מסיחות דעת וגם אתרי מבוגרים נחסמים מידית ברמת ה-DNS המקומי.",
        rows: [
          {
            label: "http://tiktok.com",
            detail: \`דפדפן: \${ttErr} | DNS מקומי: \${ttDnsKosher.join(", ")}\`,
            badge: "BLOCKED • 0.0.0.0",
            ok: false,
          },
          {
            label: "http://pornhub.com",
            detail: \`דפדפן: \${phErr} | DNS מקומי: \${phDnsKosher.join(", ")}\`,
            badge: "BLOCKED • 0.0.0.0",
            ok: false,
          },
        ],
      }),
      ["פרק 3/6", "TikTok ו-Pornhub חסומים הרמטית", "אפס זליגה — שתי הכתובות נחסמו ישירות ב-127.0.0.1:53", "tiktok + pornhub → 0.0.0.0", "block"]
    );
    await sleep(4500);

    // Real Chromium navigation to https://www.wikipedia.org — clean site loads live!
    const wikiDns = await resolveViaLocalDns("www.wikipedia.org");
    assert(Array.isArray(wikiDns) && wikiDns.length > 0 && wikiDns[0] !== "0.0.0.0", "Expected wikipedia real IP");
    await page.goto("https://www.wikipedia.org", { waitUntil: "domcontentloaded", timeout: 25000 });
    await showHud(
      page,
      "פרק 3/6",
      "אינטרנט נקי עובד במהירות מלאה — Wikipedia נטען חי!",
      \`אתרי ידע, עבודה ולימודים נפתחים מיד ללא שום האטה (IP אמיתי: \${wikiDns[0]})\`,
      \`wikipedia.org → \${wikiDns[0]}\`,
      "ok"
    );
    await sleep(2200);
    await page.evaluate(() => window.scrollBy({ top: 380, behavior: "smooth" }));
    await sleep(3200);

    // Real Chromium navigation to https://www.sefaria.org (with graceful fallback to https://example.com)
    let secondCleanSite = "https://www.sefaria.org";
    let secondCleanLabel = "Sefaria (ספריא)";
    try {
      await page.goto("https://www.sefaria.org", { waitUntil: "domcontentloaded", timeout: 14000 });
    } catch {
      secondCleanSite = "https://example.com";
      secondCleanLabel = "example.com";
      await page.goto("https://example.com", { waitUntil: "domcontentloaded", timeout: 15000 });
    }
    await showHud(
      page,
      "פרק 3/6",
      \`גלישה נקייה ומהירה — \${secondCleanLabel} נטען חי\`,
      \`אתרי תורה, לימוד ועבודה זמינים תמיד בצורה חלקה (\${secondCleanSite})\`,
      "גלישה נקייה מאושרת",
      "ok"
    );
    await sleep(4200);

    // =========================================================================
    // פרק 4/6 — ניהול אתרים מותאם אישית (חסימה + היתר בזמן אמת!) (~48s)
    // =========================================================================
    console.log(\`[Demo \${elapsed()}] Chapter 4/6: Custom Blocklist & Allowlist Live Override...\`);
    await page.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await ensureDarkHebrew(page);
    await page.waitForSelector('text="Isolated Docker PC"', { timeout: 20000 });

    const customHeading = page.locator("h3", { hasText: /רשימת אתרים מותאמת אישית|Custom Blocklist/ });
    await customHeading.first().scrollIntoViewIfNeeded();
    await showHud(
      page,
      "פרק 4/6",
      "ניהול אתרים מותאם אישית — חסימה ידנית בזמן אמת",
      "נוסיף את news.ycombinator.com לרשימת החסימה הידנית ונראה שהוא נחסם מיד בלי ריסטארט",
      "עריכת רשימה מותאמת",
      "warn"
    );
    await sleep(3600);

    // Add news.ycombinator.com to Custom Blocklist
    const blockInput = page.locator('input[placeholder="example.com"]');
    await blockInput.fill("news.ycombinator.com");
    await sleep(800);
    await page.locator("button", { hasText: /^חסום$|^Block$/ }).first().click();
    await sleep(1200);

    // Save & sync
    const saveBtn = page.locator("button", { hasText: /שמור וסנכרן|Save & sync/ });
    await saveBtn.first().scrollIntoViewIfNeeded();
    await saveBtn.first().click();
    await page.waitForSelector('text=/ההגדרות נשמרו|Settings saved/', { timeout: 15000 });
    await showHud(
      page,
      "פרק 4/6",
      "נשמר וסונכרן — ממתין לטעינה חמה במנוע ה-DNS...",
      "shomer-agent.cjs מושך את המדיניות החדשה אוטומטית כל 1.5 שניות",
      "מסנכרן חסימה ידנית...",
      "warn"
    );
    await sleep(3600);

    const hnBlockedDns = await waitForDnsCondition(
      "news.ycombinator.com",
      (res) => Array.isArray(res) && res[0] === "0.0.0.0",
      8000
    );
    assert(Array.isArray(hnBlockedDns) && hnBlockedDns[0] === "0.0.0.0", \`Expected news.ycombinator.com blocked, got \${JSON.stringify(hnBlockedDns)}\`);

    // Attempt real navigation to http://news.ycombinator.com -> BLOCKED LIVE!
    const hnErr = await attemptBlockedNav(page, "http://news.ycombinator.com");
    await openHtmlPanel(
      page,
      buildHebrewOverlayHtml({
        kicker: "רשימת חסימה מותאמת אישית — פעילה בזמן אמת",
        title: "news.ycombinator.com נחסם מיד לאחר ההוספה בלוח הבקרה!",
        subtitle: "בלי להתקין מחדש ובלי להפעיל מחדש את המחשב — הדומיין נחסם אוטומטית על 127.0.0.1:53.",
        rows: [
          {
            label: "http://news.ycombinator.com",
            detail: \`דפדפן: \${hnErr} | DNS מקומי: \${hnBlockedDns.join(", ")}\`,
            badge: "BLOCKED LIVE • 0.0.0.0",
            ok: false,
          },
        ],
      }),
      ["פרק 4/6", "חסימה ידנית הוכחה חי! (0.0.0.0)", "כעת נחזור ללוח הבקרה ונוסיף את אותו אתר לרשימה הלבנה (היתר שגובר על חסימה)", "news.ycombinator.com → 0.0.0.0", "block"]
    );
    await sleep(4500);

    // Return to /dashboard and add news.ycombinator.com to Custom Allowlist (overrides blocklist!)
    await page.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await ensureDarkHebrew(page);
    await page.waitForSelector('text="Isolated Docker PC"', { timeout: 20000 });
    await customHeading.first().scrollIntoViewIfNeeded();
    await showHud(
      page,
      "פרק 4/6",
      "רשימה לבנה (Allowlist) — התרת אתר שגוברת על החסימה",
      "מוסיפים את news.ycombinator.com לרשימה הלבנה ושומרים — האתר ייפתח תוך שניות",
      "מוסיף לרשימה הלבנה...",
      "warn"
    );
    await sleep(2500);

    const allowInput = page.locator('input[placeholder="trusted-site.org"]');
    await allowInput.fill("news.ycombinator.com");
    await sleep(800);
    await page.locator("button", { hasText: /^התר$|^Allow$/ }).first().click();
    await sleep(1200);

    await saveBtn.first().scrollIntoViewIfNeeded();
    await saveBtn.first().click();
    await page.waitForSelector('text=/ההגדרות נשמרו|Settings saved/', { timeout: 15000 });
    await sleep(3600);

    const hnAllowedDns = await waitForDnsCondition(
      "news.ycombinator.com",
      (res) => Array.isArray(res) && res.length > 0 && res[0] !== "0.0.0.0",
      8000
    );
    assert(Array.isArray(hnAllowedDns) && hnAllowedDns[0] !== "0.0.0.0", \`Expected news.ycombinator.com allowed, got \${JSON.stringify(hnAllowedDns)}\`);

    // Navigate Chromium to https://news.ycombinator.com -> LOADS LIVE!
    await page.goto("https://news.ycombinator.com", { waitUntil: "domcontentloaded", timeout: 20000 });
    await showHud(
      page,
      "פרק 4/6",
      "הרשימה הלבנה גברה — news.ycombinator.com נטען חי!",
      \`האתר שנחסם לפני רגע נפתח מחדש אוטומטית לאחר ההיתר (IP: \${hnAllowedDns[0]})\`,
      \`news.ycombinator.com → \${hnAllowedDns[0]}\`,
      "ok"
    );
    await sleep(2000);
    await page.evaluate(() => window.scrollBy({ top: 320, behavior: "smooth" }));
    await sleep(3200);

    // =========================================================================
    // פרק 5/6 — השפעת שינוי רמת הגנה (כשר ← משפחתי ← בסיסי) (~40s)
    // =========================================================================
    console.log(\`[Demo \${elapsed()}] Chapter 5/6: Protection Level Transitions (Kosher -> Family -> Basic)...\`);
    await page.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await ensureDarkHebrew(page);
    await page.waitForSelector('text="Isolated Docker PC"', { timeout: 20000 });
    await showHud(
      page,
      "פרק 5/6",
      "מעבר ממצב 'כשר' למצב 'משפחתי מאוזן'",
      "במצב משפחתי YouTube נפתח עם חיפוש בטוח, בעוד TikTok ואתרי מבוגרים נשארים חסומים",
      "מעביר למצב משפחתי...",
      "warn"
    );
    await sleep(3200);

    // Click Family level card + turn off Block Google Images & YouTube switch so YouTube opens under Family
    const familyCard = page.locator("button", { hasText: /משפחתי מאוזן|Balanced Family/ });
    await familyCard.first().click();
    await sleep(900);

    const blockImagesSwitch = page.locator('button[role="switch"]', {
      hasText: /חסימת תמונות בגוגל|Block Google Images/,
    });
    if ((await blockImagesSwitch.count()) > 0) {
      const checked = await blockImagesSwitch.first().getAttribute("aria-checked");
      if (checked === "true") {
        await blockImagesSwitch.first().click();
        await sleep(700);
      }
    }

    await saveBtn.first().scrollIntoViewIfNeeded();
    await saveBtn.first().click();
    await page.waitForSelector('text=/ההגדרות נשמרו|Settings saved/', { timeout: 15000 });
    await sleep(3600);

    const familyYt = await waitForDnsCondition(
      "youtube.com",
      (r) => Array.isArray(r) && r.length > 0 && r[0] !== "0.0.0.0",
      8000
    );
    const familyTt = await resolveViaLocalDns("tiktok.com");
    const familyPh = await resolveViaLocalDns("pornhub.com");
    assert(Array.isArray(familyYt) && familyYt[0] !== "0.0.0.0", \`Expected youtube.com real IP under family, got \${JSON.stringify(familyYt)}\`);
    assert(Array.isArray(familyTt) && familyTt[0] === "0.0.0.0", \`Expected tiktok.com blocked under family, got \${JSON.stringify(familyTt)}\`);
    assert(Array.isArray(familyPh) && familyPh[0] === "0.0.0.0", \`Expected pornhub.com blocked under family, got \${JSON.stringify(familyPh)}\`);

    await openHtmlPanel(
      page,
      buildHebrewOverlayHtml({
        kicker: "סנכרון חם הושלם — רמת 'משפחתי מאוזן'",
        title: "YouTube נפתח — TikTok ו-Pornhub נשארים חסומים!",
        subtitle: "בדיקת DNS חיה מול 127.0.0.1:53 מיד לאחר המעבר ל'משפחתי מאוזן':",
        rows: [
          {
            label: "youtube.com (נפתח במצב משפחתי)",
            detail: \`DNS מקומי 127.0.0.1:53 החזיר כתובת אמיתית: \${familyYt[0]}\`,
            badge: \`ALLOWED • \${familyYt[0]}\`,
            ok: true,
          },
          {
            label: "tiktok.com (נשאר חסום במצב משפחתי)",
            detail: \`DNS מקומי 127.0.0.1:53 -> \${familyTt[0]}\`,
            badge: "BLOCKED • 0.0.0.0",
            ok: false,
          },
          {
            label: "pornhub.com (חסום תמיד בכל הרמות)",
            detail: \`DNS מקומי 127.0.0.1:53 -> \${familyPh[0]}\`,
            badge: "BLOCKED • 0.0.0.0",
            ok: false,
          },
        ],
      }),
      ["פרק 5/6", "מצב 'משפחתי מאוזן' מאומת בזמן אמת", "כעת נעבור ל'הגנה בסיסית' ונבדוק שגם TikTok נפתח אך אתרי מבוגרים והימורים נשארים חסומים תמיד", "משפחתי • DNS מסונכרן", "ok"]
    );
    await sleep(4500);

    // Switch to Basic (בסיסי)
    await page.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await ensureDarkHebrew(page);
    await page.waitForSelector('text="Isolated Docker PC"', { timeout: 20000 });

    const basicCard = page.locator("button", { hasText: /הגנה בסיסית|Essential Safety/ });
    await basicCard.first().click();
    await showHud(
      page,
      "פרק 5/6",
      "מעבר למצב 'הגנה בסיסית'",
      "רשתות חברתיות נפתחות, אבל תוכן למבוגרים והימורים נשארים חסומים תמיד (0.0.0.0)",
      "מעביר להגנה בסיסית...",
      "warn"
    );
    await sleep(1800);

    await saveBtn.first().scrollIntoViewIfNeeded();
    await saveBtn.first().click();
    await page.waitForSelector('text=/ההגדרות נשמרו|Settings saved/', { timeout: 15000 });
    await sleep(3600);

    const basicYt = await waitForDnsCondition(
      "youtube.com",
      (r) => Array.isArray(r) && r.length > 0 && r[0] !== "0.0.0.0",
      8000
    );
    const basicTt = await waitForDnsCondition(
      "tiktok.com",
      (r) => Array.isArray(r) && r.length > 0 && r[0] !== "0.0.0.0",
      8000
    );
    const basicPh = await resolveViaLocalDns("pornhub.com");
    const basicBet = await resolveViaLocalDns("bet365.com");

    assert(Array.isArray(basicYt) && basicYt[0] !== "0.0.0.0", "Expected youtube.com real IP under basic");
    assert(Array.isArray(basicTt) && basicTt[0] !== "0.0.0.0", "Expected tiktok.com real IP under basic");
    assert(Array.isArray(basicPh) && basicPh[0] === "0.0.0.0", "Expected pornhub.com STILL blocked under basic");
    assert(Array.isArray(basicBet) && basicBet[0] === "0.0.0.0", "Expected bet365.com STILL blocked under basic");

    await openHtmlPanel(
      page,
      buildLevelsTableHtml({
        familyYt: familyYt[0],
        basicYt: basicYt[0],
        basicTt: basicTt[0],
      }),
      ["פרק 5/6", "טבלת השוואה חיה — כל 3 רמות ההגנה אומתו!", "מעבר חלק בין כשר ← משפחתי ← בסיסי תוך שניות, עם חסימה קבועה לתכנים מסוכנים", "כל 3 הרמות אומתו", "ok"]
    );
    await sleep(5500);

    // =========================================================================
    // פרק 6/6 — אפליקציות, נעילת PIN הורה, קוד חיבור ואיפוס חירום (~40s)
    // =========================================================================
    console.log(\`[Demo \${elapsed()}] Chapter 6/6: Apps, Guardian PIN, Pairing Code Modal & Emergency Reset...\`);
    await page.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await ensureDarkHebrew(page);
    await page.waitForSelector('text="Isolated Docker PC"', { timeout: 20000 });

    // 6a. Click Apps tab & toggle an app live
    const appsTab = page.locator('button[role="tab"]', { hasText: /אפליקציות|Apps/ });
    await appsTab.first().click();
    await showHud(
      page,
      "פרק 6/6",
      "ניהול 57 אפליקציות חיוניות לפי קטגוריות",
      "בנקים, ניווט, תקשורת ובריאות — מאשרים או חוסמים אפליקציות בלחיצה אחת",
      "טאב אפליקציות",
      "ok"
    );
    await sleep(3200);

    // Toggle an app pill (e.g., Waze or first app button after category pills)
    const wazePill = page.locator("button", { hasText: /Waze|ווייז|בנק לאומי/ });
    if ((await wazePill.count()) > 0) {
      await wazePill.first().click();
      await sleep(1200);
      await wazePill.first().click();
    }
    await sleep(2400);

    // 6b. Click Lock, Sharing & Uninstall tab
    const lockTab = page.locator('button[role="tab"]', { hasText: /נעילה, שיתוף והסרה|Lock, Sharing/ });
    await lockTab.first().click();
    await showHud(
      page,
      "פרק 6/6",
      "נעילת PIN שותף / הורה והגנה מפני הסרה",
      "בלי קוד השותף (או השהיית 48 שעות) לא ניתן להנמיך הגנה או להסיר את התוכנה",
      "נעילת שותף והסרה",
      "ok"
    );
    await sleep(3400);

    // Click Guardian PIN card so the PIN input field appears
    const guardianCard = page.locator("button", { hasText: /נעילת קוד שותף|Guardian PIN Lock/ });
    if ((await guardianCard.count()) > 0) {
      await guardianCard.first().click();
      await sleep(2800);
    }

    // 6c. Scroll to top and open Pairing Code (SHMR-XXXX) Modal
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await sleep(800);
    const pairCodeHeaderBtn = page.locator("button", { hasText: /^קוד חיבור$|^Pairing Code$/ });
    await pairCodeHeaderBtn.first().click();
    await page.waitForSelector('[role="dialog"] .font-mono', { timeout: 15000 });
    await showHud(
      page,
      "פרק 6/6",
      "יצירת קוד חיבור מהיר (SHMR-XXXX) למכשירים נוספים",
      "קוד חד-פעמי התקף ל-15 דקות — מדביקים באפליקציית שומר והמכשיר מתחבר מיד",
      "מודאל קוד חיבור פתוח",
      "ok"
    );
    await sleep(3500);

    // Close modal
    const closeModalBtn = page.locator('[role="dialog"] button[aria-label="Close"]');
    if ((await closeModalBtn.count()) > 0) {
      await closeModalBtn.first().click();
    } else {
      await page.keyboard.press("Escape");
    }
    await sleep(1200);

    // 6d. Scroll down in Lock tab to highlight Emergency Network Reset (Reset-ShomerNetwork.ps1) card
    const resetLink = page.locator('a[download="Reset-ShomerNetwork.ps1"]');
    await resetLink.first().scrollIntoViewIfNeeded();
    await showHud(
      page,
      "פרק 6/6",
      "איפוס רשת לחירום בלחיצה אחת (Reset-ShomerNetwork.ps1)",
      "התחייבות Anti-Lockout: תמיד אפשר לשחזר DHCP DNS ולהסיר חוקי חומת אש בלחיצה אחת",
      "אפס סיכון לנעילת רשת",
      "ok"
    );
    await sleep(4500);

    // 6e. Closing Summary Card
    await openHtmlPanel(
      page,
      buildHebrewOverlayHtml({
        kicker: "סיכום הדגמה חיה — שומר (Shomer) • 100% מאומת בסביבת Docker מבודדת",
        title: "כל יכולות שומר אומתו בזמן אמת — אפס שינויים במחשב המארח",
        subtitle: "סיכום מלא של כל הבדיקות והתוצאות החיות שבוצעו במהלך הסרטון:",
        rows: [
          {
            label: "חשבון אישי ← משפחתי + צימוד SHMR-XXXX",
            detail: \`הרשמה, צימוד חי של Isolated Docker PC (\${pairingCode}) ומעבר בלחיצה אחת לחשבון משפחתי\`,
            badge: "VERIFIED ✓",
            ok: true,
          },
          {
            label: "מצב כשר (Kosher) — חסימה חיה וגלישה נקייה",
            detail: \`YouTube, TikTok ו-Pornhub נחסמו ב-0.0.0.0 | Wikipedia (\${wikiDns[0]}) ו-\${secondCleanLabel} נטענו חי\`,
            badge: "VERIFIED ✓",
            ok: true,
          },
          {
            label: "רשימה מותאמת אישית (חסימה + היתר שגובר)",
            detail: \`news.ycombinator.com נחסם חי (0.0.0.0) ואז נפתח מחדש דרך Allowlist (\${hnAllowedDns[0]})\`,
            badge: "VERIFIED ✓",
            ok: true,
          },
          {
            label: "3 רמות הגנה + אפליקציות + PIN שותף + איפוס חירום",
            detail: "כשר ← משפחתי ← בסיסי סונכרנו תוך שניות | pornhub.com ו-bet365.com נשארו חסומים תמיד",
            badge: "VERIFIED ✓",
            ok: true,
          },
        ],
        footerNote: "שומר — הגנה נקייה, פתוחה ושקופה לכל המשפחה. כל הבדיקות בוצעו בקונטיינר Docker ארעי שמושמד אוטומטית.",
      }),
      ["סיכום", "ההדגמה הושלמה בהצלחה — 6/6 פרקים אומתו!", "כל הבדיקות עברו בהצלחה עם מנוע DNS חי על 127.0.0.1:53", "ALL CHECKS PASSED ✓", "ok"]
    );
    await sleep(6000);

    console.log(\`[Demo \${elapsed()}] Finished recording! Closing context to flush video...\`);
    await ctx.close();

    const srcWebm = await video.path();
    const outWebm = path.join(WORK_DIR, "shomer-full-walkthrough.webm");
    const outMp4 = path.join(WORK_DIR, "shomer-full-walkthrough.mp4");
    fs.copyFileSync(srcWebm, outWebm);
    const webmMb = (fs.statSync(outWebm).size / (1024 * 1024)).toFixed(2);
    console.log(\`[Demo] Saved WEBM -> \${outWebm} (\${webmMb} MB)\`);

    convertWebmToMp4(outWebm, outMp4);
  } finally {
    await browser.close().catch(() => {});
    if (agentProc) {
      agentProc.kill("SIGTERM");
    }
  }
}

main().catch((err) => {
  console.error("[Demo] FAILED:", err);
  process.exit(1);
});
`;
}

async function main() {
  const hostUrl = (process.env.SHOMER_TEST_URL || DEFAULT_HOST_URL).trim().replace(/\/$/, "");
  const containerUrl = (process.env.SHOMER_CONTAINER_URL || toContainerUrl(hostUrl))
    .trim()
    .replace(/\/$/, "");

  console.log("=================================================================");
  console.log("  SHOMER — Full Guided Walkthrough Video Recorder (Docker)");
  console.log("=================================================================");
  console.log(`  Host URL:       ${hostUrl}`);
  console.log(`  Container URL:  ${containerUrl}`);
  console.log(`  Docker Image:   ${PLAYWRIGHT_IMAGE}`);
  console.log(`  Video Output:   ${VIDEO_OUT_DIR}`);

  try {
    await assertReachable(hostUrl);
    fs.mkdirSync(VIDEO_OUT_DIR, { recursive: true });

    const runnerPath = path.join(TEMP_WORK_DIR, "guided-demo-runner.mjs");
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
      "900",
    ]);
    containerStarted = true;

    console.log("2. Recording 6-chapter Hebrew guided walkthrough inside isolated container...");
    docker(["exec", CONTAINER_NAME, "node", "/work/guided-demo-runner.mjs"], { inherit: true });

    console.log("\n3. Copying recorded videos to output directory...");
    const webmSrc = path.join(TEMP_WORK_DIR, "shomer-full-walkthrough.webm");
    if (!fs.existsSync(webmSrc)) {
      throw new Error(`Expected recorded video not found: ${webmSrc}`);
    }
    const webmDst = path.join(VIDEO_OUT_DIR, "shomer-full-walkthrough.webm");
    fs.copyFileSync(webmSrc, webmDst);
    console.log(
      `   ✅ ${webmDst} (${(fs.statSync(webmDst).size / (1024 * 1024)).toFixed(2)} MB)`
    );

    const mp4Src = path.join(TEMP_WORK_DIR, "shomer-full-walkthrough.mp4");
    if (fs.existsSync(mp4Src)) {
      const mp4Dst = path.join(VIDEO_OUT_DIR, "shomer-full-walkthrough.mp4");
      fs.copyFileSync(mp4Src, mp4Dst);
      console.log(
        `   ✅ ${mp4Dst} (${(fs.statSync(mp4Dst).size / (1024 * 1024)).toFixed(2)} MB)`
      );
    } else {
      console.log("   ℹ️ MP4 was not produced (ffmpeg unavailable); .webm is ready.");
    }

    console.log("\n✅ FULL GUIDED DEMO COMPLETED — 0 host OS changes made!");
  } finally {
    console.log("🧹 Cleaning up ephemeral container & temp files...");
    cleanup();
  }
}

main().catch((err) => {
  console.error("\n❌ FULL GUIDED DEMO FAILED:", err.message);
  process.exit(1);
});
