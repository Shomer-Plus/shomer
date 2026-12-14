#!/usr/bin/env node
import dgram from "node:dgram";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execSync } from "node:child_process";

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
  queryBuf.copy(header, 0, 0, 2); // Transaction ID
  const flags = 0x8180 | (rcode & 0x0f); // Response + Recursion Available + RCODE
  header.writeUInt16BE(flags, 2);
  header.writeUInt16BE(1, 4); // QDCOUNT = 1
  header.writeUInt16BE(ipv4Bytes ? 1 : 0, 6); // ANCOUNT
  header.writeUInt16BE(0, 8);
  header.writeUInt16BE(0, 10);

  const question = queryBuf.subarray(12, questionEnd);
  if (!ipv4Bytes) {
    return Buffer.concat([header, question]);
  }

  const answer = Buffer.alloc(16);
  answer.writeUInt16BE(0xc00c, 0); // Pointer to QNAME at offset 12
  answer.writeUInt16BE(1, 2); // Type A
  answer.writeUInt16BE(1, 4); // Class IN
  answer.writeUInt32BE(60, 6); // TTL 60s
  answer.writeUInt16BE(4, 10); // RDLENGTH 4
  answer[12] = ipv4Bytes[0];
  answer[13] = ipv4Bytes[1];
  answer[14] = ipv4Bytes[2];
  answer[15] = ipv4Bytes[3];

  return Buffer.concat([header, question, answer]);
}

function buildBlockedSet(policy) {
  const blocked = new Set(BASE_BLOCKED_DOMAINS);
  if (policy.blockGoogleImages || policy.level === "kosher" || policy.level === "strict") {
    for (const d of STRICT_MEDIA_DOMAINS) blocked.add(d);
  }
  return blocked;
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
  if (!state?.serverUrl || !state?.deviceToken) return false;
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
  if (process.platform !== "win32") {
    console.log("[Shomer] Windows policy enforcement skipped (not on Windows).");
    return;
  }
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
    console.log("[Shomer] Applied Windows DNS (127.0.0.1), Browser DoH Lock & Firewall rules.");
  } catch {
    console.log("[Shomer] Note: Run as Administrator to apply system-wide Windows DNS & Firewall rules.");
  }
}

function removeWindowsEnforcement() {
  if (process.platform !== "win32") return;
  try {
    execSync(
      'powershell -NoProfile -Command "Get-NetAdapter | Where-Object { $_.Status -eq \'Up\' } | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses }; Remove-NetFirewallRule -DisplayName \'Shomer-Block-DoT-853\' -ErrorAction SilentlyContinue | Out-Null"',
      { stdio: "ignore" }
    );
    console.log("[Shomer] Restored default Windows DNS and removed Shomer firewall rules.");
  } catch {
    console.log("[Shomer] Run as Administrator to reset system DNS.");
  }
}

function startDnsServer(port, upstreamHost, applySystem) {
  let cached = readJson(CACHE_PATH, { policyVersion: 1, policy: DEFAULT_POLICY });
  let blockedSet = buildBlockedSet(cached.policy);
  const state = readJson(STATE_PATH, null);

  if (applySystem) {
    applyWindowsEnforcement();
  }

  const server = dgram.createSocket("udp4");

  server.on("message", (msg, rinfo) => {
    const q = parseDnsQuestion(msg);
    if (!q) return;

    if (q.domain === "use-application-dns.net") {
      const reply = buildDnsResponse(msg, q.questionEnd, 3, null);
      server.send(reply, rinfo.port, rinfo.address);
      return;
    }

    if (matchesDomain(q.domain, blockedSet)) {
      console.log(`[Shomer] BLOCKED  ${q.domain} -> 0.0.0.0`);
      const reply = buildDnsResponse(msg, q.questionEnd, 0, [0, 0, 0, 0]);
      server.send(reply, rinfo.port, rinfo.address);
      return;
    }

    if (cached.policy.enforceSafeSearch && SAFE_SEARCH_IPS[q.domain] && q.qtype === 1) {
      const ip = SAFE_SEARCH_IPS[q.domain];
      console.log(`[Shomer] SAFESEARCH ${q.domain} -> ${ip.join(".")}`);
      const reply = buildDnsResponse(msg, q.questionEnd, 0, ip);
      server.send(reply, rinfo.port, rinfo.address);
      return;
    }

    const upstream = dgram.createSocket("udp4");
    const timer = setTimeout(() => {
      try { upstream.close(); } catch {}
    }, 3000);

    upstream.on("message", (resp) => {
      clearTimeout(timer);
      server.send(resp, rinfo.port, rinfo.address);
      upstream.close();
    });
    upstream.on("error", () => {
      clearTimeout(timer);
      try { upstream.close(); } catch {}
    });
    upstream.send(msg, 53, upstreamHost);
  });

  server.bind(port, "127.0.0.1", () => {
    console.log(
      `[Shomer] Local DNS Protection ACTIVE on 127.0.0.1:${port} (level: ${cached.policy.level}, blocked: ${blockedSet.size} rules, upstream: ${upstreamHost})`
    );
  });

  if (state?.deviceToken) {
    let delayMs = 15000;
    const poll = async () => {
      try {
        const ok = await syncOnce(state, (nextPolicy, nextVersion) => {
          if (nextVersion !== cached.policyVersion) {
            cached = { policyVersion: nextVersion, policy: nextPolicy };
            blockedSet = buildBlockedSet(nextPolicy);
            console.log(
              `[Shomer] Policy hot-reloaded -> v${nextVersion} (level: ${nextPolicy.level}, rules: ${blockedSet.size})`
            );
          }
        });
        delayMs = ok ? 30000 : Math.min(delayMs * 2, 300000);
      } catch {
        delayMs = Math.min(delayMs * 2, 300000);
      }
      setTimeout(poll, delayMs);
    };
    setTimeout(poll, 3000);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] || "start";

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

  if (cmd === "uninstall") {
    removeWindowsEnforcement();
    return;
  }

  const portIdx = args.indexOf("--port");
  const port = portIdx !== -1 ? Number(args[portIdx + 1]) : 53;
  const applySystem = args.includes("--system");
  startDnsServer(port, "1.1.1.3", applySystem);
}

main().catch((err) => {
  console.error(`[Shomer] Error: ${err.message}`);
  process.exit(1);
});
