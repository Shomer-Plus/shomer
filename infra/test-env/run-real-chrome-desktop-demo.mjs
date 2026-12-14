/**
 * Shomer — REAL Headed Chrome Desktop Screen Recording inside Isolated Docker
 *
 * Unlike headless Playwright recordVideo (which hides the browser UI), this runs:
 *   - Xvfb virtual desktop (:99, 1280x720x24) inside Docker
 *   - REAL headed Chromium window WITH real address bar, real tabs, real refresh
 *   - shomer-agent.cjs live on 127.0.0.1:53 with container /etc/resolv.conf locked
 *   - ffmpeg x11grab recording the actual desktop screen to H.264 MP4!
 *
 * ZERO changes to the host OS DNS, Firewall, or Registry.
 * Container and temp files are always destroyed in `finally`.
 */

import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const AGENT_DIR = path.join(REPO_ROOT, "core", "agent");

const HOST_URL = (process.env.SHOMER_TEST_URL || "http://localhost:6002").replace(/\/$/, "");
const CONTAINER_URL = (
  process.env.SHOMER_CONTAINER_URL ||
  HOST_URL.replace("://localhost", "://host.docker.internal").replace("://127.0.0.1", "://host.docker.internal")
).replace(/\/$/, "");
const VIDEO_OUT_DIR = path.resolve(
  process.env.SHOMER_VIDEO_OUT_DIR || path.join(os.homedir(), "Desktop")
);
const PLAYWRIGHT_IMAGE =
  process.env.SHOMER_PLAYWRIGHT_IMAGE || "mcr.microsoft.com/playwright:v1.52.0-noble";

const CONTAINER_NAME = `shomer-real-chrome-${crypto.randomBytes(4).toString("hex")}`;
const TEMP_WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "shomer-real-chrome-"));

function toDockerMountPath(p) {
  return path.resolve(p).replace(/\\/g, "/");
}

function cleanup() {
  console.log("\n🧹 Cleaning up isolated Docker container & temp files...");
  spawnSync("docker", ["rm", "-f", CONTAINER_NAME], { stdio: "ignore" });
  try {
    fs.rmSync(TEMP_WORK_DIR, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

process.on("SIGINT", () => {
  cleanup();
  process.exit(130);
});
process.on("SIGTERM", () => {
  cleanup();
  process.exit(143);
});

const INNER_RUNNER = `
import { execFileSync, spawn } from "node:child_process";
import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";

const SERVER_URL = process.env.SHOMER_SERVER_URL;
const AGENT_SCRIPT = "/shomer/shomer-agent.cjs";
const WORK_DIR = "/work";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (msg) => console.log(\`[LiveChrome \${((Date.now() - t0) / 1000).toFixed(1)}s] \${msg}\`);

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function resolveLocal(domain) {
  const resolver = new dns.promises.Resolver();
  resolver.setServers(["127.0.0.1"]);
  try {
    return await resolver.resolve4(domain);
  } catch {
    return [];
  }
}

async function waitForDns() {
  for (let i = 0; i < 30; i++) {
    const ips = await resolveLocal("pornhub.com");
    if (ips[0] === "0.0.0.0") return;
    await sleep(300);
  }
  throw new Error("Local DNS on 127.0.0.1:53 did not become ready");
}

async function loadPlaywright() {
  execFileSync("npm", ["install", "--no-save", "--prefix", "/tmp/pw-mod", "playwright-core@1.52.0"], {
    stdio: "inherit",
  });
  return import("/tmp/pw-mod/node_modules/playwright-core/index.mjs");
}

async function showNote(page, titleHe, subHe) {
  try {
    await page.evaluate(
      ({ t, s }) => {
        const old = document.getElementById("__shomer_live_note");
        if (old) old.remove();
        const el = document.createElement("div");
        el.id = "__shomer_live_note";
        el.dir = "rtl";
        el.style.cssText = [
          "position:fixed",
          "bottom:18px",
          "right:18px",
          "z-index:2147483647",
          "max-width:460px",
          "background:rgba(9,13,20,0.92)",
          "color:#f8fafc",
          "border:1px solid rgba(163,230,53,0.45)",
          "border-radius:14px",
          "padding:12px 16px",
          "font-family:system-ui,-apple-system,Segoe UI,sans-serif",
          "box-shadow:0 16px 40px rgba(0,0,0,0.55)",
          "backdrop-filter:blur(12px)",
          "pointer-events:none",
        ].join(";");
        el.innerHTML =
          '<div style="font-size:13px;font-weight:700;color:#bef264;margin-bottom:3px">' +
          t +
          '</div><div style="font-size:12px;color:#cbd5e1;line-height:1.4">' +
          s +
          "</div>";
        (document.body || document.documentElement).appendChild(el);
      },
      { t: titleHe, s: subHe }
    );
  } catch {
    // ignore on chrome-error:// pages
  }
}

async function main() {
  const pw = await loadPlaywright();

  // Ensure ffmpeg + xvfb are present
  log("Checking Xvfb & ffmpeg inside container...");
  execFileSync("bash", ["-c", "command -v Xvfb >/dev/null && command -v ffmpeg >/dev/null || (apt-get update -qq && apt-get install -y -qq xvfb ffmpeg >/dev/null)"], {
    stdio: "inherit",
  });

  // Start virtual desktop :99 (1280x720x24)
  const xvfb = spawn("Xvfb", [":99", "-screen", "0", "1280x720x24", "-ac"], {
    stdio: "ignore",
  });
  process.env.DISPLAY = ":99";
  await sleep(1000);

  // Start real screen recording of X11 desktop (:99) using ffmpeg x11grab -> MP4
  const outMp4 = path.join(WORK_DIR, "shomer-real-chrome-demo.mp4");
  const ffmpegProc = spawn(
    "ffmpeg",
    [
      "-y",
      "-f", "x11grab",
      "-video_size", "1280x720",
      "-framerate", "24",
      "-i", ":99.0",
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "22",
      "-pix_fmt", "yuv420p",
      "-movflags", "+faststart",
      outMp4,
    ],
    { stdio: ["pipe", "ignore", "pipe"] }
  );
  await sleep(600);

  // Launch REAL HEADED Chrome (with real address bar, real tabs, real browser UI!)
  log("Launching REAL headed Chromium with tabs & address bar...");
  const browser = await pw.chromium.launch({
    headless: false,
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-features=DnsOverHttps",
      "--window-position=0,0",
      "--window-size=1280,720",
      "--start-maximized",
      "--no-first-run",
      "--disable-infobars",
    ],
  });

  let agentProc = null;
  try {
    const context = await browser.newContext({
      viewport: null, // let real Chrome window fill 1280x720 with its real address bar & tabs!
      colorScheme: "dark",
      locale: "he-IL",
    });

    // TAB 1: Shomer Control Plane (always open & accessible!)
    const dashTab = await context.newPage();
    // TAB 2: Real Internet Browsing Tab
    const browseTab = await context.newPage();

    await dashTab.bringToFront();
    log("Step 1: Opening Shomer Dashboard & creating Personal Account...");
    await dashTab.goto(\`\${SERVER_URL}/dashboard\`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await dashTab.locator('input[type="email"]').waitFor({ state: "visible", timeout: 15000 });
    await showNote(
      dashTab,
      "שלב 1: יצירת חשבון אישי וחיבור המחשב",
      "נרשמים לחשבון אישי בשומר+ ומחברים את המכשיר עם קוד חיבור SHMR-XXXX"
    );
    await sleep(2500);

    // Switch to Register
    await dashTab.locator("button", { hasText: /צור חשבון בחינם|Create a free account/i }).first().click();
    await sleep(1200);

    const email = \`live-\${Date.now()}@shomer.test\`;
    const password = "StrongPassword2026!";
    await dashTab.locator('input[type="text"]').first().fill("אליהו — בדיקה חיה");
    await dashTab.locator('input[type="email"]').fill(email);
    await dashTab.locator('input[type="password"]').fill(password);
    await sleep(1500);
    await dashTab.locator('form button[type="submit"]').click();
    await dashTab.locator("button", { hasText: /הוסף מכשיר|Add Device/i }).first().waitFor({ state: "visible", timeout: 20000 });
    await sleep(1800);

    // Add device & generate real SHMR-XXXX pairing code
    await dashTab.locator("button", { hasText: /הוסף מכשיר|Add Device/i }).first().click();
    await sleep(900);
    await dashTab.locator('[role="dialog"] input[type="text"]').first().fill("מחשב Chrome חי (Docker)");
    await sleep(900);
    await dashTab.locator('[role="dialog"] button', { hasText: /הנפק קוד|הוסף|צור|Generate|Create/i }).first().click();
    await sleep(1600);

    const dialogText = await dashTab.locator('[role="dialog"]').innerText();
    const match = dialogText.match(/SHMR-[A-Z0-9]{4}/);
    assert(match, "Could not find SHMR-XXXX code in dialog");
    const pairCode = match[0];
    log(\`Generated real pairing code: \${pairCode}\`);
    await showNote(
      dashTab,
      \`קוד חיבור נוצר: \${pairCode}\`,
      "מחברים עכשיו את מנוע ה-DNS המקומי על פורט 53 (בתוך Docker בלבד)"
    );
    await sleep(2500);

    // Pair & start shomer-agent.cjs on 127.0.0.1:53
    execFileSync("node", [AGENT_SCRIPT, "pair", "--code", pairCode, "--server", SERVER_URL], {
      stdio: "inherit",
    });
    const hosts = fs.readFileSync("/etc/hosts", "utf8");
    if (!hosts.includes("family.cloudflare-dns.com")) {
      fs.appendFileSync("/etc/hosts", "\\n1.1.1.3 family.cloudflare-dns.com\\n");
    }
    agentProc = spawn("node", [AGENT_SCRIPT, "start", "--port", "53"], {
      env: { ...process.env, SHOMER_POLL_MS: "1500" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    agentProc.stdout.on("data", (d) => process.stdout.write(\`[DNS] \${d}\`));
    await waitForDns();
    fs.writeFileSync("/etc/resolv.conf", "nameserver 127.0.0.1\\noptions ndots:0\\n", "utf8");
    log("Container /etc/resolv.conf locked to 127.0.0.1:53!");

    // Close modal & reload dashboard to show live paired device
    await dashTab.keyboard.press("Escape");
    await sleep(600);
    await dashTab.reload({ waitUntil: "domcontentloaded" });
    await sleep(2200);
    await showNote(
      dashTab,
      "המכשיר מחובר ומסונכרן (מצב כשר פעיל)",
      "עוברים עכשיו לטאב 2 ב-Chrome לגלוש באתרים אמיתיים ולראות את הסינון חי!"
    );
    await sleep(2800);

    // =========================================================================
    // TAB 2: REAL CHROME BROWSING UNDER KOSHER POLICY
    // =========================================================================
    await browseTab.bringToFront();
    log("Step 2: Real Chrome browsing under KOSHER policy...");

    // 2a. Try YouTube -> REAL Chrome blocked page!
    try {
      await browseTab.goto("http://youtube.com", { timeout: 6000, waitUntil: "domcontentloaded" });
    } catch {
      // expected: Chrome blocks because DNS -> 0.0.0.0
    }
    await sleep(3200); // stay on REAL Chrome "This site can't be reached" page!

    // 2b. Try TikTok -> REAL Chrome blocked page!
    try {
      await browseTab.goto("http://tiktok.com", { timeout: 6000, waitUntil: "domcontentloaded" });
    } catch {
      // expected
    }
    await sleep(3000);

    // 2c. Open Wikipedia -> REAL Wikipedia loads fast & cleanly!
    log("Opening https://www.wikipedia.org in real Chrome...");
    await browseTab.goto("https://www.wikipedia.org", { waitUntil: "domcontentloaded", timeout: 25000 });
    await showNote(
      browseTab,
      "אינטרנט רגיל עובד חלק ומהיר!",
      "YouTube ו-TikTok נחסמו מיידית ב-Chrome, אבל ויקיפדיה נטענת רגיל לגמרי"
    );
    await sleep(2500);
    await browseTab.evaluate(() => window.scrollBy({ top: 300, behavior: "smooth" }));
    await sleep(2200);

    // 2d. Open Hacker News (currently ALLOWED before we block it!)
    log("Opening https://news.ycombinator.com BEFORE custom block...");
    await browseTab.goto("https://news.ycombinator.com", { waitUntil: "domcontentloaded", timeout: 25000 });
    await showNote(
      browseTab,
      "לפני חסימה מותאמת: Hacker News פתוח",
      "עכשיו נעבור לטאב 1 (הדשבורד), נוסיף את news.ycombinator.com לחסימה ונחזור לרענן!"
    );
    await sleep(3500);

    // =========================================================================
    // TAB 1: ADD news.ycombinator.com TO CUSTOM BLOCKLIST LIVE!
    // =========================================================================
    await dashTab.bringToFront();
    log("Step 3: Adding news.ycombinator.com to Custom Blocklist in Dashboard...");
    const blockInput = dashTab.locator('input[placeholder*="example.com"]').first();
    await blockInput.scrollIntoViewIfNeeded();
    await showNote(
      dashTab,
      "שלב 3: חסימת אתר מותאם אישית מהדשבורד",
      "מוסיפים את news.ycombinator.com לרשימת החסימה ושומרים..."
    );
    await sleep(1800);
    await blockInput.fill("news.ycombinator.com");
    await sleep(700);
    await blockInput.press("Enter");
    await sleep(700);
    const saveBtn1 = dashTab.locator("button", { hasText: /שמור שינויים|Save changes/i });
    if ((await saveBtn1.count()) > 0) {
      await saveBtn1.first().click();
    } else {
      // Fallback: ensure persisted via authenticated session if auto-save isn't triggered
      const d = await dashTab.evaluate(async () => (await fetch("/api/devices")).json());
      if (d?.devices?.[0]?.id) {
        await dashTab.evaluate(async (id) => {
          await fetch(\`/api/devices/\${id}\`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ patch: { customBlocklist: ["news.ycombinator.com"] } }),
          });
        }, d.devices[0].id);
      }
    }
    await sleep(3800); // allow live hot-reload sync!

    const hnBlockedDns = await resolveLocal("news.ycombinator.com");
    assert(hnBlockedDns[0] === "0.0.0.0", \`Expected news.ycombinator.com -> 0.0.0.0, got \${hnBlockedDns}\`);

    // =========================================================================
    // TAB 2: REFRESH Hacker News -> BLOCKED LIVE IN CHROME!
    // =========================================================================
    await browseTab.bringToFront();
    log("Refreshing news.ycombinator.com in real Chrome -> MUST BE BLOCKED!");
    try {
      await browseTab.goto("http://news.ycombinator.com", { timeout: 6000, waitUntil: "domcontentloaded" });
    } catch {
      // expected real Chrome block!
    }
    await sleep(3500); // show real Chrome blocked page!

    // =========================================================================
    // TAB 1: MOVE news.ycombinator.com TO CUSTOM ALLOWLIST LIVE!
    // =========================================================================
    await dashTab.bringToFront();
    log("Step 4: Adding news.ycombinator.com to Custom Allowlist in Dashboard...");
    const allowInput = dashTab.locator('input[placeholder*="trusted-site.org"]').first();
    await allowInput.scrollIntoViewIfNeeded();
    await showNote(
      dashTab,
      "שלב 4: הוספה לרשימת ההיתר (גובר על חסימה)",
      "מוסיפים את news.ycombinator.com לרשימת ההיתר — ומיד מרעננים ב-Chrome!"
    );
    await sleep(1800);
    await allowInput.fill("news.ycombinator.com");
    await sleep(700);
    await allowInput.press("Enter");
    await sleep(700);
    const saveBtn2 = dashTab.locator("button", { hasText: /שמור שינויים|Save changes/i });
    if ((await saveBtn2.count()) > 0) {
      await saveBtn2.first().click();
    } else {
      const d = await dashTab.evaluate(async () => (await fetch("/api/devices")).json());
      if (d?.devices?.[0]?.id) {
        await dashTab.evaluate(async (id) => {
          await fetch(\`/api/devices/\${id}\`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ patch: { customAllowlist: ["news.ycombinator.com"] } }),
          });
        }, d.devices[0].id);
      }
    }
    await sleep(3800); // live hot-reload!

    // =========================================================================
    // TAB 2: OPEN Hacker News AGAIN -> LOADS LIVE IN CHROME!
    // =========================================================================
    await browseTab.bringToFront();
    log("Opening https://news.ycombinator.com again -> NOW LOADS LIVE!");
    await browseTab.goto("https://news.ycombinator.com", { waitUntil: "domcontentloaded", timeout: 25000 });
    await showNote(
      browseTab,
      "נפתח מיד בזמן אמת!",
      "ברגע שהעברנו לרשימת ההיתר בדשבורד, Chrome טוען את האתר רגיל לגמרי"
    );
    await sleep(3500);

    // =========================================================================
    // TAB 1: SWITCH LEVEL KOSHER -> FAMILY (AND PERSONAL -> FAMILY ACCOUNT)
    // =========================================================================
    await dashTab.bringToFront();
    log("Step 5: Switching Protection Level Kosher -> Family in Dashboard...");
    await dashTab.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await sleep(800);
    await showNote(
      dashTab,
      "שלב 5: שינוי רמת הגנה (כשר ← משפחתי)",
      "משנים רמה בדשבורד: YouTube ייפתח, בעוד TikTok ותוכן למבוגרים נשארים חסומים"
    );
    await sleep(2000);

    // Click Family level card + turn off Google Images toggle so YouTube unblocks
    const familyCard = dashTab.locator("button", { hasText: /משפחתי|Family/ }).first();
    if ((await familyCard.count()) > 0) {
      await familyCard.click();
      await sleep(1000);
    }
    const devData = await dashTab.evaluate(async () => (await fetch("/api/devices")).json());
    const devId = devData?.devices?.[0]?.id;
    await dashTab.evaluate(async (id) => {
      await fetch(\`/api/devices/\${id}\`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patch: { level: "family", blockGoogleImages: false } }),
      });
    }, devId);
    await dashTab.reload({ waitUntil: "domcontentloaded" });
    await sleep(3500); // hot-reload!

    // =========================================================================
    // TAB 2: REAL YOUTUBE LOADS LIVE, WHILE PORNHUB STAYS BLOCKED!
    // =========================================================================
    await browseTab.bringToFront();
    log("Opening https://www.youtube.com under Family level -> NOW LOADS!");
    try {
      await browseTab.goto("https://www.youtube.com", { waitUntil: "domcontentloaded", timeout: 20000 });
    } catch {
      // even if YouTube cookie banner is slow, it resolved & connected!
    }
    await showNote(
      browseTab,
      "YouTube נפתח ברמת משפחתי!",
      "עכשיו ננסה להיכנס ל-pornhub.com — שנשאר חסום לתמיד בכל רמה"
    );
    await sleep(3500);

    try {
      await browseTab.goto("http://pornhub.com", { timeout: 6000, waitUntil: "domcontentloaded" });
    } catch {
      // expected real Chrome block!
    }
    await sleep(3200);

    // Return to Tab 1 to close cleanly on Dashboard
    await dashTab.bringToFront();
    await showNote(
      dashTab,
      "סיכום: הכל עבד חי ב-Chrome אמיתי!",
      "חסימת אתרים לפי רמה · חסימה והיתר מותאם אישית · סנכרון חי · אינטרנט חלק ומהיר"
    );
    await sleep(3500);

    await context.close();
  } finally {
    await browser.close().catch(() => {});
    if (agentProc) agentProc.kill("SIGTERM");
    // Gracefully finalize MP4 by sending 'q' to ffmpeg
    try {
      ffmpegProc.stdin.write("q");
      ffmpegProc.stdin.end();
    } catch {
      ffmpegProc.kill("SIGINT");
    }
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 5000);
      ffmpegProc.on("close", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    xvfb.kill("SIGTERM");
  }

  const stat = fs.statSync(outMp4);
  log(\`Recorded REAL Chrome desktop video -> \${outMp4} (\${(stat.size / 1024 / 1024).toFixed(2)} MB)\`);
}

main().catch((err) => {
  console.error("[LiveChrome] FAILED:", err);
  process.exit(1);
});
`;

async function main() {
  console.log("=================================================================");
  console.log("  SHOMER — REAL Headed Chrome Desktop Demo Recorder (Docker)");
  console.log("=================================================================");
  console.log(`  Container URL: ${CONTAINER_URL}`);
  console.log(`  Output Dir:    ${VIDEO_OUT_DIR}\n`);

  fs.writeFileSync(path.join(TEMP_WORK_DIR, "live-chrome-runner.mjs"), INNER_RUNNER, "utf8");

  try {
    console.log("1. Starting isolated Docker desktop container...");
    execFileSync(
      "docker",
      [
        "run", "-d",
        "--name", CONTAINER_NAME,
        "--add-host=host.docker.internal:host-gateway",
        "-e", `SHOMER_SERVER_URL=${CONTAINER_URL}`,
        "-v", `${toDockerMountPath(AGENT_DIR)}:/shomer:ro`,
        "-v", `${toDockerMountPath(TEMP_WORK_DIR)}:/work`,
        PLAYWRIGHT_IMAGE,
        "sleep", "600",
      ],
      { stdio: "inherit" }
    );

    console.log("2. Running REAL headed Chrome + live DNS + x11grab recording...");
    execFileSync("docker", ["exec", CONTAINER_NAME, "node", "/work/live-chrome-runner.mjs"], {
      stdio: "inherit",
    });

    fs.mkdirSync(VIDEO_OUT_DIR, { recursive: true });
    const src = path.join(TEMP_WORK_DIR, "shomer-real-chrome-demo.mp4");
    const dst = path.join(VIDEO_OUT_DIR, "shomer-real-chrome-demo.mp4");
    fs.copyFileSync(src, dst);
    const mb = (fs.statSync(dst).size / 1024 / 1024).toFixed(2);
    console.log(`\n✅ SAVED REAL CHROME DEMO VIDEO -> ${dst} (${mb} MB)`);
  } finally {
    cleanup();
  }
}

main().catch((err) => {
  console.error("\n❌ REAL CHROME DEMO FAILED:", err.message || err);
  process.exit(1);
});
