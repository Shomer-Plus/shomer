const dgram = require("node:dgram");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execSync } = require("node:child_process");

const DATA_DIR =
  process.env.SHOMER_DATA_DIR ||
  (process.platform === "win32"
    ? path.join(process.env.LOCALAPPDATA || os.homedir(), "Shomer")
    : path.join(os.homedir(), ".shomer"));

const STATE_PATH = path.join(DATA_DIR, "agent-state.json");
const CACHE_PATH = path.join(DATA_DIR, "policy-cache.json");

const DEFAULT_POLICY = {
  level: "kosher",
  hideAppStore: true,
  blockGoogleImages: true,
  blockWhatsAppChannels: true,
  enforceSafeSearch: true,
  lockMode: "unlocked",
};

const SAFE_SEARCH_IPS = {
  "google.com": [216, 239, 38, 120],
  "www.google.com": [216, 239, 38, 120],
  "www.google.co.il": [216, 239, 38, 120],
  "google.co.il": [216, 239, 38, 120],
  "www.bing.com": [204, 79, 197, 220],
  "duckduckgo.com": [52, 149, 246, 39],
};

const BASE_BLOCKED_DOMAINS = [
  "pornhub.com",
  "xvideos.com",
  "xnxx.com",
  "onlyfans.com",
  "bet365.com",
  "888casino.com",
];

const STRICT_MEDIA_DOMAINS = [
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "tiktok.com",
  "www.tiktok.com",
  "instagram.com",
  "www.instagram.com",
  "reddit.com",
  "x.com",
  "encrypted-tbn0.gstatic.com",
  "encrypted-tbn1.gstatic.com",
  "encrypted-tbn2.gstatic.com",
  "encrypted-tbn3.gstatic.com",
  "images.google.com",
  "images.google.co.il",
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, obj) {
  ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

function parseDnsQuestion(buf) {
  if (buf.length < 12) return null;
  let offset = 12;
  const labels = [];
  while (offset < buf.length) {
    const len = buf[offset];
    if (len === 0) {
      offset += 1;
      break;
    }
    if ((len & 0xc0) === 0xc0 || offset + 1 + len > buf.length) return null;
    labels.push(buf.subarray(offset + 1, offset + 1 + len).toString("ascii"));
    offset += 1 + len;
  }
  if (offset + 4 > buf.length) return null;
  const qtype = buf.readUInt16BE(offset);
  const qclass = buf.readUInt16BE(offset + 2);
  return {
    domain: labels.join(".").toLowerCase(),
    questionEnd: offset + 4,
    qtype,
    qclass,
  };
}

function buildDnsResponse(queryBuf, questionEnd, rcode, ipv4Bytes) {
  const header = Buffer.alloc(12);
  queryBuf.copy(header, 0, 0, 2);
  const flags = 0x8180 | (rcode & 0x0f);
  header.writeUInt16BE(flags, 2);
  header.writeUInt16BE(1, 4);
  header.writeUInt16BE(ipv4Bytes ? 1 : 0, 6);
  header.writeUInt16BE(0, 8);
  header.writeUInt16BE(0, 10);

  const question = queryBuf.subarray(12, questionEnd);
  if (!ipv4Bytes) {
    return Buffer.concat([header, question]);
  }

  const answer = Buffer.alloc(16);
  answer.writeUInt16BE(0xc00c, 0);
  answer.writeUInt16BE(1, 2);
  answer.writeUInt16BE(1, 4);
  answer.writeUInt32BE(60, 6);
  answer.writeUInt16BE(4, 10);
  answer[12] = ipv4Bytes[0];
  answer[13] = ipv4Bytes[1];
  answer[14] = ipv4Bytes[2];
  answer[15] = ipv4Bytes[3];

  return Buffer.concat([header, question, answer]);
}

const FAMILY_BLOCKED_DOMAINS = [
  "tiktok.com",
  "www.tiktok.com",
  "reddit.com",
  "www.reddit.com",
];

const OSS_LIST_FILES = ["adult.txt", "malware.txt", "gambling.txt", "vpn_bypass.txt"];
const DNS_CACHE_MAX_ENTRIES = 10000;
const DNS_CACHE_MIN_TTL_S = 30;
const DNS_CACHE_MAX_TTL_S = 300;
const DNS_CACHE_DEFAULT_TTL_S = 120;
const ossListsCache = new Map();

function loadOssListDomains(listsDir) {
  if (!listsDir) return [];
  const resolved = path.resolve(listsDir);
  if (ossListsCache.has(resolved)) {
    return ossListsCache.get(resolved);
  }
  const loaded = [];
  try {
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      return loaded;
    }
    for (const file of OSS_LIST_FILES) {
      const filePath = path.join(resolved, file);
      if (!fs.existsSync(filePath)) continue;
      const content = fs.readFileSync(filePath, "utf8");
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim().toLowerCase();
        if (!line || line.charCodeAt(0) === 35 || line.charCodeAt(0) === 33) continue; // '#' or '!'
        loaded.push(line);
      }
    }
    ossListsCache.set(resolved, loaded);
  } catch {
    // Ignore unreadable lists directory
  }
  return loaded;
}

function extractMinTtlSeconds(buf, defaultTtl = DNS_CACHE_DEFAULT_TTL_S) {
  if (!buf || buf.length < 12) return defaultTtl;
  const qdcount = buf.readUInt16BE(4);
  const ancount = buf.readUInt16BE(6);
  if (ancount === 0) return defaultTtl;

  let offset = 12;
  for (let q = 0; q < qdcount; q++) {
    while (offset < buf.length) {
      const len = buf[offset];
      if (len === 0) {
        offset += 1;
        break;
      }
      if ((len & 0xc0) === 0xc0) {
        offset += 2;
        break;
      }
      offset += 1 + len;
    }
    offset += 4; // qtype + qclass
    if (offset > buf.length) return defaultTtl;
  }

  let minTtl = Infinity;
  for (let a = 0; a < ancount; a++) {
    if (offset >= buf.length) break;
    while (offset < buf.length) {
      const len = buf[offset];
      if (len === 0) {
        offset += 1;
        break;
      }
      if ((len & 0xc0) === 0xc0) {
        offset += 2;
        break;
      }
      offset += 1 + len;
    }
    if (offset + 10 > buf.length) break;
    const ttl = buf.readUInt32BE(offset + 4);
    const rdlength = buf.readUInt16BE(offset + 8);
    if (ttl < minTtl) minTtl = ttl;
    offset += 10 + rdlength;
  }

  if (!Number.isFinite(minTtl)) return defaultTtl;
  return Math.max(DNS_CACHE_MIN_TTL_S, Math.min(DNS_CACHE_MAX_TTL_S, minTtl));
}

function getCachedDnsResponse(cache, key, queryMsg) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  // LRU refresh
  cache.delete(key);
  cache.set(key, entry);
  const reply = Buffer.from(entry.buf);
  queryMsg.copy(reply, 0, 0, 2);
  return reply;
}

function setCachedDnsResponse(cache, key, respBuf) {
  if (!respBuf || respBuf.length < 12) return;
  const rcode = respBuf[3] & 0x0f;
  if (rcode !== 0 && rcode !== 3) return;
  const ttlSec = extractMinTtlSeconds(respBuf, DNS_CACHE_DEFAULT_TTL_S);
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= DNS_CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, {
    buf: Buffer.from(respBuf),
    expiresAt: Date.now() + ttlSec * 1000,
  });
}

function normalizeDomain(d) {
  return String(d || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^\.+|\.+$/g, "");
}

function buildBlockedSet(policy, listsDir = process.env.SHOMER_LISTS_DIR) {
  const p = policy || DEFAULT_POLICY;
  const blocked = new Set(BASE_BLOCKED_DOMAINS);
  const ossDomains = loadOssListDomains(listsDir);
  for (let i = 0; i < ossDomains.length; i++) {
    blocked.add(ossDomains[i]);
  }
  if (p.level === "family") {
    for (const d of FAMILY_BLOCKED_DOMAINS) blocked.add(d);
  }
  if (p.blockGoogleImages || p.level === "kosher" || p.level === "strict") {
    for (const d of STRICT_MEDIA_DOMAINS) blocked.add(d);
  }
  if (Array.isArray(p.customBlocklist)) {
    for (const raw of p.customBlocklist) {
      const clean = normalizeDomain(raw);
      if (clean) blocked.add(clean);
    }
  }
  return blocked;
}

function buildAllowSet(policy) {
  const allowed = new Set();
  if (Array.isArray(policy.customAllowlist)) {
    for (const raw of policy.customAllowlist) {
      const clean = normalizeDomain(raw);
      if (clean) allowed.add(clean);
    }
  }
  return allowed;
}

function matchesDomain(domain, set) {
  if (set.has(domain)) return true;
  let current = domain;
  while (current.includes(".")) {
    current = current.slice(current.indexOf(".") + 1);
    if (set.has(current)) return true;
  }
  return false;
}

async function pairWithServer(code, serverUrl) {
  const url = `${serverUrl.replace(/\/$/, "")}/api/sync/pair`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Pairing failed (${res.status})`);
  }
  writeJsonAtomic(STATE_PATH, {
    serverUrl,
    deviceToken: data.deviceToken,
    deviceId: data.device.id,
    deviceName: data.device.name,
  });
  writeJsonAtomic(CACHE_PATH, {
    policyVersion: data.device.policyVersion,
    policy: data.device.policy,
  });
  console.log(`[Shomer] Paired "${data.device.name}" successfully!`);
  console.log(`[Shomer] Cached policy locally at: ${CACHE_PATH}`);
}

async function syncOnce(state, onUpdate) {
  if (!state || !state.serverUrl || !state.deviceToken) return false;
  const url = `${state.serverUrl.replace(/\/$/, "")}/api/sync/policy`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${state.deviceToken}` },
  });
  if (!res.ok) return false;
  const data = await res.json();
  writeJsonAtomic(CACHE_PATH, data);
  onUpdate(data.policy, data.policyVersion);
  return true;
}

function applyWindowsEnforcement() {
  if (process.platform !== "win32") return;
  try {
    execSync(
      'reg add "HKLM\\SOFTWARE\\Policies\\Google\\Chrome" /v DnsOverHttpsMode /t REG_SZ /d off /f',
      { stdio: "ignore" }
    );
    execSync(
      'reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge" /v DnsOverHttpsMode /t REG_SZ /d off /f',
      { stdio: "ignore" }
    );
    execSync(
      'powershell -NoProfile -Command "New-NetFirewallRule -DisplayName \'Shomer-Block-DoT-853\' -Direction Outbound -Protocol TCP -RemotePort 853 -Action Block -ErrorAction SilentlyContinue | Out-Null"',
      { stdio: "ignore" }
    );
    execSync(
      'powershell -NoProfile -Command "Get-NetAdapter | Where-Object { $_.Status -eq \'Up\' } | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses (\'127.0.0.1\') }"',
      { stdio: "ignore" }
    );
    console.log("[Shomer] System-wide Windows DNS (127.0.0.1), Browser DoH Lock & Firewall active.");
  } catch {
    console.log("[Shomer] Running in user mode. Right-click -> Run as Administrator for system-wide DNS lock.");
  }
}

function installWindowsBootService() {
  if (process.platform !== "win32") {
    console.log("[Shomer] Boot service installer is for Windows (use systemd on Linux / launchd on macOS).");
    return;
  }
  const exe = process.execPath;
  try {
    execSync(
      `schtasks /Create /F /SC ONSTART /RU SYSTEM /RL HIGHEST /TN "ShomerProtectionService" /TR "\\"${exe}\\" start --port 53 --system"`,
      { stdio: "inherit" }
    );
    console.log("[Shomer] Registered Windows SYSTEM boot task 'ShomerProtectionService' (survives restarts & offline boots).");
  } catch {
    console.error("[Shomer] Administrator privileges required to install Windows boot service.");
    process.exit(1);
  }
}

function removeWindowsEnforcement() {
  if (process.platform !== "win32") return;
  try {
    execSync('schtasks /Delete /F /TN "ShomerProtectionService"', { stdio: "ignore" });
  } catch {}
  try {
    execSync(
      'powershell -NoProfile -Command "Get-NetAdapter | Where-Object { $_.Status -eq \'Up\' } | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses }; Remove-NetFirewallRule -DisplayName \'Shomer-Block-DoT-853\' -ErrorAction SilentlyContinue | Out-Null"',
      { stdio: "ignore" }
    );
    console.log("[Shomer] Removed boot task, restored default Windows DNS, and removed Shomer firewall rules.");
  } catch {
    console.log("[Shomer] Run as Administrator to reset system DNS.");
  }
}

function startDnsServer(port, upstreamHost, applySystem) {
  let cached = readJson(CACHE_PATH, { policyVersion: 1, policy: DEFAULT_POLICY });
  let blockedSet = buildBlockedSet(cached.policy);
  let allowSet = buildAllowSet(cached.policy);
  const dnsCache = new Map();
  const state = readJson(STATE_PATH, null);

  if (applySystem) {
    applyWindowsEnforcement();
  }

  const server = dgram.createSocket("udp4");

  server.on("message", (msg, rinfo) => {
    const q = parseDnsQuestion(msg);
    if (!q) return;

    if (q.domain === "use-application-dns.net") {
      server.send(buildDnsResponse(msg, q.questionEnd, 3, null), rinfo.port, rinfo.address);
      return;
    }

    if (!matchesDomain(q.domain, allowSet) && matchesDomain(q.domain, blockedSet)) {
      console.log(`[Shomer] BLOCKED    ${q.domain} -> 0.0.0.0`);
      server.send(buildDnsResponse(msg, q.questionEnd, 0, [0, 0, 0, 0]), rinfo.port, rinfo.address);
      return;
    }

    if (cached.policy.enforceSafeSearch && SAFE_SEARCH_IPS[q.domain] && q.qtype === 1) {
      const ip = SAFE_SEARCH_IPS[q.domain];
      console.log(`[Shomer] SAFESEARCH ${q.domain} -> ${ip.join(".")}`);
      server.send(buildDnsResponse(msg, q.questionEnd, 0, ip), rinfo.port, rinfo.address);
      return;
    }

    const cacheKey = `${q.domain}:${q.qtype}`;
    const hit = getCachedDnsResponse(dnsCache, cacheKey, msg);
    if (hit) {
      server.send(hit, rinfo.port, rinfo.address);
      return;
    }

    fetch("https://family.cloudflare-dns.com/dns-query", {
      method: "POST",
      headers: {
        "Content-Type": "application/dns-message",
        Accept: "application/dns-message",
      },
      body: msg,
    })
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => {
        if (buf) {
          const respBuf = Buffer.from(buf);
          setCachedDnsResponse(dnsCache, cacheKey, respBuf);
          server.send(respBuf, rinfo.port, rinfo.address);
        }
      })
      .catch(() => {});
  });

  server.on("error", (err) => {
    console.error(`[Shomer] Socket error on port ${port}: ${err.message}`);
    process.exit(1);
  });

  server.bind(port, "127.0.0.1", () => {
    console.log("=========================================================");
    console.log("  SHOMER (שומר) — On-Device Content Protection ACTIVE");
    console.log("=========================================================");
    console.log(`  Local DNS:   127.0.0.1:${port}`);
    console.log(`  Level:       ${cached.policy.level} (${blockedSet.size} active block rules)`);
    console.log(`  Cache File:  ${CACHE_PATH}`);
    console.log("  Press Ctrl+C to stop.");
  });

  if (state && state.deviceToken) {
    const basePollMs = Number(process.env.SHOMER_POLL_MS) || 30000;
    let delayMs = basePollMs;
    const poll = async () => {
      try {
        const ok = await syncOnce(state, (nextPolicy, nextVersion) => {
          if (nextVersion !== cached.policyVersion) {
            cached = { policyVersion: nextVersion, policy: nextPolicy };
            blockedSet = buildBlockedSet(nextPolicy);
            allowSet = buildAllowSet(nextPolicy);
            dnsCache.clear();
            console.log(
              `[Shomer] Hot-reloaded policy v${nextVersion} (level: ${nextPolicy.level}, rules: ${blockedSet.size}, allow: ${allowSet.size})`
            );
          }
        });
        delayMs = ok ? basePollMs : Math.min(delayMs * 2, 300000);
      } catch {
        delayMs = Math.min(delayMs * 2, 300000);
      }
      setTimeout(poll, delayMs);
    };
    setTimeout(poll, Math.min(basePollMs, 2000));
  }
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] && !args[0].startsWith("--") ? args[0] : "start";

  if (cmd === "version" || args.includes("--version")) {
    console.log("shomer 0.1.0 (windows-x64)");
    return;
  }

  if (cmd === "login") {
    const emailIdx = args.indexOf("--email");
    const passIdx = args.indexOf("--password");
    const serverIdx = args.indexOf("--server");
    const nameIdx = args.indexOf("--name");
    const email = emailIdx !== -1 ? args[emailIdx + 1] : "";
    const password = passIdx !== -1 ? args[passIdx + 1] : "";
    const serverUrl = serverIdx !== -1 ? args[serverIdx + 1] : "http://localhost:6002";
    const platform =
      process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : "linux";
    const deviceName = nameIdx !== -1 ? args[nameIdx + 1] : `${os.hostname()} (${platform})`;
    if (!email || !password) {
      console.error("Usage: shomer login --email you@example.com --password <pass> --server <url>");
      process.exit(1);
    }
    const url = `${serverUrl.replace(/\/$/, "")}/api/sync/login-pair`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, deviceName, platform }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Login failed (${res.status})`);
    }
    writeJsonAtomic(STATE_PATH, {
      serverUrl,
      deviceToken: data.deviceToken,
      deviceId: data.device.id,
      deviceName: data.device.name,
    });
    writeJsonAtomic(CACHE_PATH, {
      policyVersion: data.device.policyVersion,
      policy: data.device.policy,
    });
    console.log(`[Shomer] Signed into "${data.familyName || email}"!`);
    console.log(`[Shomer] Auto-detected & registered device: "${data.device.name}" (${data.device.platform})`);
    console.log(`[Shomer] Cached policy locally at: ${CACHE_PATH}`);
    return;
  }

  if (cmd === "pair") {
    const codeIdx = args.indexOf("--code");
    const serverIdx = args.indexOf("--server");
    const code = codeIdx !== -1 ? args[codeIdx + 1] : args[1];
    const serverUrl = serverIdx !== -1 ? args[serverIdx + 1] : "http://localhost:6001";
    if (!code) {
      console.error("Usage: shomer pair --code SHMR-XXXX --server http://localhost:6001");
      process.exit(1);
    }
    await pairWithServer(code, serverUrl);
    return;
  }

  if (cmd === "install-service") {
    installWindowsBootService();
    return;
  }

  if (cmd === "uninstall") {
    removeWindowsEnforcement();
    return;
  }

  const portIdx = args.indexOf("--port");
  const port = portIdx !== -1 ? Number(args[portIdx + 1]) : 53;
  const applySystem = args.includes("--system") || port === 53;
  startDnsServer(port, "1.1.1.3", applySystem);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`[Shomer] Error: ${err.message}`);
    process.exit(1);
  });
}

module.exports = {
  buildBlockedSet,
  buildAllowSet,
  matchesDomain,
  parseDnsQuestion,
  buildDnsResponse,
  extractMinTtlSeconds,
  getCachedDnsResponse,
  setCachedDnsResponse,
  loadOssListDomains,
  startDnsServer,
};
