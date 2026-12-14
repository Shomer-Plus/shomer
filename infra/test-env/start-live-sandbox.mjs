/**
 * Shomer — Interactive Clean-Install Live Sandbox (noVNC on http://localhost:6080)
 *
 * Starts a CLEAN, UNPROTECTED isolated Linux desktop inside Docker with:
 *   - Real Chrome open to Shomer Dashboard (http://host.docker.internal:6002/dashboard)
 *   - An interactive terminal with 2 simple system-wide commands:
 *       shomer-install SHMR-XXXX   (installs & pairs Shomer system-wide for the entire OS!)
 *       shomer-reset               (uninstalls & restores original DNS cleanly!)
 *
 * ZERO changes to the host PC's Internet, DNS, Firewall, or Registry!
 * Stop & remove anytime:  docker rm -f shomer-live-sandbox
 */

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const AGENT_DIR = path.join(REPO_ROOT, "core", "agent");
const LISTS_DIR = path.join(REPO_ROOT, "lists", "builder", "dist");

const HOST_URL = (process.env.SHOMER_TEST_URL || "http://localhost:6002").replace(/\/$/, "");
const CONTAINER_URL = (
  process.env.SHOMER_CONTAINER_URL ||
  HOST_URL.replace("://localhost", "://host.docker.internal").replace("://127.0.0.1", "://host.docker.internal")
).replace(/\/$/, "");
const VNC_PORT = process.env.SHOMER_VNC_PORT || "6080";
const CONTAINER_NAME = "shomer-live-sandbox";
const IMAGE = process.env.SHOMER_PLAYWRIGHT_IMAGE || "mcr.microsoft.com/playwright:v1.52.0-noble";

function toDockerMountPath(p) {
  return path.resolve(p).replace(/\\/g, "/");
}

async function main() {
  console.log("=================================================================");
  console.log("  SHOMER — Clean-Install Interactive Docker Sandbox (noVNC)");
  console.log("=================================================================");

  spawnSync("docker", ["rm", "-f", CONTAINER_NAME], { stdio: "ignore" });

  const startupScript = `#!/usr/bin/env bash
set -e
export DEBIAN_FRONTEND=noninteractive

echo "[Sandbox] Installing lightweight desktop + noVNC + xterm..."
if ! command -v x11vnc >/dev/null 2>&1 || ! command -v xterm >/dev/null 2>&1 || [ ! -d /usr/share/novnc ]; then
  apt-get update -qq
  apt-get install -y -qq xvfb fluxbox x11vnc novnc websockify xterm >/dev/null
fi

# Backup original container resolv.conf so shomer-reset restores it cleanly
cp /etc/resolv.conf /etc/resolv.conf.shomer-backup

# Install global 'shomer-install' command inside the sandbox (Real Account Sign-In + Auto Device Detection)
cat << 'EOF' > /usr/local/bin/shomer-install
#!/usr/bin/env bash
set -e
SERVER="${CONTAINER_URL}"

echo ""
echo "========================================================="
echo "  SHOMER+ SYSTEM-WIDE INSTALLER (REAL ACCOUNT SIGN-IN)"
echo "========================================================="
echo "Sign in with your Shomer account to protect this machine."
echo "(Don't have one yet? Create it in Chrome on the left!)"
echo ""
read -rp "  Email: " SHOMER_EMAIL
read -rsp "  Password: " SHOMER_PASS
echo ""
echo ""

if [ -z "$SHOMER_EMAIL" ] || [ -z "$SHOMER_PASS" ]; then
  echo "Error: Email and password are required."
  exit 1
fi

echo "[1/4] Stopping any previous Shomer DNS instance..."
pkill -f "shomer-agent.cjs start" 2>/dev/null || true

echo "[2/4] Signing in & auto-detecting this machine ($(hostname) / Linux)..."
node /shomer/shomer-agent.cjs login --email "$SHOMER_EMAIL" --password "$SHOMER_PASS" --server "$SERVER"

if ! grep -q "family.cloudflare-dns.com" /etc/hosts; then
  echo "1.1.1.3 family.cloudflare-dns.com" >> /etc/hosts
fi

echo "[3/4] Starting Shomer DNS engine on 127.0.0.1:53 (645,000+ OSS domains + TTL Cache)..."
SHOMER_LISTS_DIR=/lists SHOMER_POLL_MS=2000 node /shomer/shomer-agent.cjs start --port 53 >/tmp/shomer-dns.log 2>&1 &

for i in $(seq 1 30); do
  if grep -q "On-Device Content Protection ACTIVE" /tmp/shomer-dns.log 2>/dev/null; then
    break
  fi
  sleep 0.4
done

echo "[4/4] Locking SYSTEM-WIDE DNS (/etc/resolv.conf -> 127.0.0.1) for ALL apps & browsers..."
printf "nameserver 127.0.0.1\\noptions ndots:0\\n" > /etc/resolv.conf

echo ""
echo "  ✅ CONNECTED & PROTECTED SYSTEM-WIDE!"
echo "  - Refresh the Dashboard in Chrome: this machine appeared AUTOMATICALLY!"
echo "  - Open a new tab in Chrome and test youtube.com, tiktok.com, pornhub.com, wikipedia.org!"
echo "  - Live DNS log below (Ctrl+C exits log; run 'shomer-reset' to uninstall & restore DNS):"
echo "========================================================="
tail -f /tmp/shomer-dns.log
EOF
chmod +x /usr/local/bin/shomer-install

# Install global 'shomer-reset' command inside the sandbox
cat << 'EOF' > /usr/local/bin/shomer-reset
#!/usr/bin/env bash
echo ""
echo "[Shomer Emergency Reset] Stopping Shomer DNS & restoring original system DNS..."
pkill -f "shomer-agent.cjs start" 2>/dev/null || true
if [ -f /etc/resolv.conf.shomer-backup ]; then
  cp /etc/resolv.conf.shomer-backup /etc/resolv.conf
fi
rm -rf /root/.shomer
echo "✅ Original DNS restored! System is back to normal unprotected Internet."
echo ""
EOF
chmod +x /usr/local/bin/shomer-reset

# Start virtual desktop :99 + fluxbox
Xvfb :99 -screen 0 1440x860x24 -ac >/tmp/xvfb.log 2>&1 &
export DISPLAY=:99
sleep 1
fluxbox >/tmp/fluxbox.log 2>&1 &
sleep 0.5

# Start VNC + noVNC on port 6080
x11vnc -display :99 -forever -shared -nopw -rfbport 5900 -bg -o /tmp/x11vnc.log
websockify --web=/usr/share/novnc/ 6080 localhost:5900 >/tmp/novnc.log 2>&1 &

# Launch Chrome (left side) open to the Shomer Dashboard
CHROME_BIN=$(find /ms-playwright -name "chrome" -type f 2>/dev/null | head -n 1)
"$CHROME_BIN" \\
  --no-sandbox \\
  --disable-dev-shm-usage \\
  --disable-features=DnsOverHttps \\
  --no-first-run \\
  --disable-infobars \\
  --window-position=0,0 \\
  --window-size=940,860 \\
  "${CONTAINER_URL}/dashboard" &

# Launch interactive terminal (right side) with clear instructions
xterm -fa 'Monospace' -fs 11 -bg '#0b0f14' -fg '#e2e8f0' -geometry 58x44+945+0 -T "Shomer+ Installer Terminal" -e bash -c '
  clear
  echo "==================================================="
  echo "  SHOMER+ CLEAN MACHINE (NOT INSTALLED YET!)"
  echo "==================================================="
  echo ""
  echo "  This machine currently has NORMAL Internet."
  echo "  Follow these 3 steps to test the FULL flow:"
  echo ""
  echo "  STEP 1: In Chrome on the left, create your Shomer"
  echo "          account (Personal or Family) — or use the"
  echo "          Demo Account (demo@shomer.app / ShomerDemo2026!)"
  echo ""
  echo "  STEP 2: Run the installer right here & sign in:"
  echo "          shomer-install"
  echo "          (Auto-detects this PC & links it to your account!)"
  echo ""
  echo "  STEP 3: Refresh Dashboard -> your PC appears automatically!"
  echo "          Open a new Chrome tab and test ANY website!"
  echo ""
  echo "  UNINSTALL / RESET ANYTIME:"
  echo "          shomer-reset"
  echo "==================================================="
  echo ""
  exec bash
' &

echo "[Sandbox] CLEAN_SANDBOX_READY_ON_6080"
tail -f /dev/null
`;

  const scriptFile = path.join(os.tmpdir(), "shomer-clean-sandbox-init.sh");
  fs.writeFileSync(scriptFile, startupScript.replace(/\r\n/g, "\n"), "utf8");

  console.log("1. Launching clean-install isolated Docker sandbox...");
  execFileSync(
    "docker",
    [
      "run", "-d",
      "--name", CONTAINER_NAME,
      "--add-host=host.docker.internal:host-gateway",
      "-p", `${VNC_PORT}:6080`,
      "-v", `${toDockerMountPath(AGENT_DIR)}:/shomer:ro`,
      "-v", `${toDockerMountPath(LISTS_DIR)}:/lists:ro`,
      "-v", `${toDockerMountPath(scriptFile)}:/init.sh:ro`,
      IMAGE,
      "bash", "/init.sh",
    ],
    { stdio: "inherit" }
  );

  console.log("2. Waiting for clean desktop + Chrome + Installer Terminal...");
  let ready = false;
  for (let i = 0; i < 90; i++) {
    const logs = spawnSync("docker", ["logs", CONTAINER_NAME], { encoding: "utf8" }).stdout || "";
    if (logs.includes("CLEAN_SANDBOX_READY_ON_6080")) {
      ready = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }

  if (!ready) {
    console.error("Sandbox did not become ready in time.");
    spawnSync("docker", ["logs", "--tail", "30", CONTAINER_NAME], { stdio: "inherit" });
    process.exit(1);
  }

  console.log("\n=================================================================");
  console.log("  ✅ CLEAN-INSTALL LIVE SANDBOX IS READY!");
  console.log(`  👉 Open Live Machine: http://localhost:${VNC_PORT}/vnc.html?autoconnect=true&resize=scale`);
  console.log("  👉 To stop & remove:  docker rm -f shomer-live-sandbox");
  console.log("=================================================================");
}

main().catch((err) => {
  console.error("FAILED:", err.message || err);
  process.exit(1);
});
