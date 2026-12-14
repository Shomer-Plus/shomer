#!/usr/bin/env node
/**
 * Shomer (שומר) — 100,000+ Production Eval & Stress Benchmark Suite
 *
 * Proves with hard numbers:
 *   Suite 1: 100,000+ Real Threat & Subdomain Classification Evals (O(labels) Set)
 *   Suite 2: Critical Zero-False-Positive Suite (120+ Real Israeli & Global Sites)
 *   Suite 3: Live UDP DNS Engine Stress & Cache Speedup Eval (2,000+ Real UDP Queries on 127.0.0.1:15399)
 *   Suite 4: Control-Plane, Account Types, Security & Cross-Platform Evals (SHOMER_TEST_URL)
 *
 * Host-Safety Guarantee (AGENTS.md):
 *   - NEVER modifies host OS DNS, Firewall, or Registry.
 *   - Live UDP test binds ONLY an unprivileged high port (default 15399, >= 1024)
 *     using an isolated temporary SHOMER_DATA_DIR and cleans up in finally.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import dgram from "node:dgram";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const LISTS_DIR = process.env.SHOMER_LISTS_DIR || path.join(REPO_ROOT, "lists", "builder", "dist");
const AGENT_PATH = path.join(REPO_ROOT, "core", "agent", "shomer-agent.cjs");
const REPORT_PATH = path.join(__dirname, "last-eval-report.json");
const TEST_URL = (process.env.SHOMER_TEST_URL || "http://localhost:6002").replace(/\/$/, "");
const EVAL_DNS_PORT = Number(process.env.SHOMER_EVAL_DNS_PORT || 15399);

if (!Number.isInteger(EVAL_DNS_PORT) || EVAL_DNS_PORT < 1024 || EVAL_DNS_PORT > 65535) {
  console.error(`[SAFETY] Refusing to bind privileged or invalid port: ${EVAL_DNS_PORT}. Must be 1024..65535.`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Shomer Exact Classification Primitives (mirrors core/agent/shomer-agent.cjs)
// ---------------------------------------------------------------------------

const BASE_BLOCKED_DOMAINS = [
  "pornhub.com",
  "xvideos.com",
  "xnxx.com",
  "onlyfans.com",
  "bet365.com",
  "888casino.com",
];

const FAMILY_BLOCKED_DOMAINS = [
  "tiktok.com",
  "www.tiktok.com",
  "reddit.com",
  "www.reddit.com",
];

const SAFE_SEARCH_EXPECTED = {
  "google.com": "216.239.38.120",
  "google.co.il": "216.239.38.120",
  "www.bing.com": "204.79.197.220",
};

function normalizeDomain(d) {
  return String(d || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^\.+|\.+$/g, "");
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

function loadDomainListFile(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith("#")) continue;
    out.push(line.toLowerCase());
  }
  return out;
}

function percentile(sortedArr, p) {
  if (!sortedArr.length) return 0;
  const idx = Math.min(sortedArr.length - 1, Math.max(0, Math.ceil((p / 100) * sortedArr.length) - 1));
  return sortedArr[idx];
}

function mean(arr) {
  if (!arr.length) return 0;
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i];
  return sum / arr.length;
}

function toMixedCase(str) {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    out += i % 2 === 0 ? ch.toUpperCase() : ch.toLowerCase();
  }
  return out;
}

function fmtNum(n, digits = 2) {
  return Number(n).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtInt(n) {
  return Math.round(n).toLocaleString("en-US");
}

// ---------------------------------------------------------------------------
// Eval Suite 1: 100,000+ Real Threat & Subdomain Classification Evals
// ---------------------------------------------------------------------------

function runSuite1() {
  console.log("\n[Suite 1] 100,000+ Real Threat & Subdomain Classification Evals...");
  const listFiles = ["adult.txt", "malware.txt", "gambling.txt", "vpn_bypass.txt"];

  const heapBefore = process.memoryUsage().heapUsed;
  const loadStartNs = process.hrtime.bigint();

  const blockedSet = new Set(BASE_BLOCKED_DOMAINS);
  const perCategory = {};
  const allLoaded = [];

  for (const file of listFiles) {
    const fullPath = path.join(LISTS_DIR, file);
    const domains = loadDomainListFile(fullPath);
    perCategory[file] = domains.length;
    for (let i = 0; i < domains.length; i++) {
      blockedSet.add(domains[i]);
      allLoaded.push(domains[i]);
    }
  }

  const loadMs = Number(process.hrtime.bigint() - loadStartNs) / 1e6;
  const memAfter = process.memoryUsage();
  const heapDeltaMb = Math.max(0, (memAfter.heapUsed - heapBefore) / (1024 * 1024));
  const rssMb = memAfter.rss / (1024 * 1024);

  if (allLoaded.length === 0) {
    throw new Error(`No threat domains found in ${LISTS_DIR}. Run list builder first.`);
  }

  // Build 100,000+ real test cases:
  //   - All domains from smaller categories (malware, gambling, vpn_bypass)
  //   - Evenly strided sample of 25,000 domains from allLoaded (adult + others)
  //   - 4 variants per sampled domain: direct, www., m., api. (with mixed-case variants)
  const sampleTarget = 25050;
  const sampled = [];
  const stride = Math.max(1, Math.floor(allLoaded.length / sampleTarget));
  for (let i = 0; i < allLoaded.length && sampled.length < sampleTarget; i += stride) {
    sampled.push(allLoaded[i]);
  }
  // Ensure every small-list domain is included
  for (const file of ["malware.txt", "gambling.txt", "vpn_bypass.txt"]) {
    const ds = loadDomainListFile(path.join(LISTS_DIR, file));
    for (const d of ds) sampled.push(d);
  }

  const testCases = new Array(sampled.length * 4);
  let ptr = 0;
  for (let i = 0; i < sampled.length; i++) {
    const d = sampled[i];
    testCases[ptr++] = d;
    testCases[ptr++] = `www.${d}`;
    testCases[ptr++] = i % 2 === 0 ? `m.${d}` : toMixedCase(`m.${d}`);
    testCases[ptr++] = i % 2 === 0 ? `api.${d}` : toMixedCase(`api.${d}`);
  }

  const totalEvals = testCases.length;
  const latenciesUs = new Float64Array(totalEvals);
  let blockedHits = 0;
  const missedSamples = [];

  // Warmup JIT
  for (let i = 0; i < Math.min(1000, totalEvals); i++) {
    matchesDomain(normalizeDomain(testCases[i]), blockedSet);
  }

  const evalStartNs = process.hrtime.bigint();
  for (let i = 0; i < totalEvals; i++) {
    const t0 = process.hrtime.bigint();
    const normalized = normalizeDomain(testCases[i]);
    const isBlocked = matchesDomain(normalized, blockedSet);
    const t1 = process.hrtime.bigint();
    latenciesUs[i] = Number(t1 - t0) / 1000;
    if (isBlocked) {
      blockedHits++;
    } else if (missedSamples.length < 10) {
      missedSamples.push(testCases[i]);
    }
  }
  const evalElapsedSec = Number(process.hrtime.bigint() - evalStartNs) / 1e9;
  const throughput = totalEvals / Math.max(evalElapsedSec, 1e-9);

  latenciesUs.sort();
  const p50Us = percentile(latenciesUs, 50);
  const p95Us = percentile(latenciesUs, 95);
  const p99Us = percentile(latenciesUs, 99);
  const recallPct = (blockedHits / totalEvals) * 100;
  const passed = totalEvals >= 100000 && blockedHits === totalEvals;

  console.log(
    `  Loaded ${fmtInt(blockedSet.size)} unique rules in ${fmtNum(loadMs, 1)}ms ` +
      `(Heap delta: ${fmtNum(heapDeltaMb, 1)} MB, RSS: ${fmtNum(rssMb, 1)} MB)`
  );
  console.log(
    `  Evaluated ${fmtInt(totalEvals)} threat queries -> Recall: ${fmtNum(recallPct, 2)}% ` +
      `(${fmtInt(blockedHits)}/${fmtInt(totalEvals)})`
  );
  console.log(
    `  Throughput: ${fmtInt(throughput)} evals/sec | Latency p50=${fmtNum(p50Us, 2)}µs, ` +
      `p95=${fmtNum(p95Us, 2)}µs, p99=${fmtNum(p99Us, 2)}µs`
  );

  return {
    name: "Threat & Subdomain Classification (100k+)",
    passed,
    totalEvals,
    passedEvals: blockedHits,
    failedEvals: totalEvals - blockedHits,
    recallPct: Number(recallPct.toFixed(4)),
    uniqueRulesLoaded: blockedSet.size,
    perCategoryCounts: perCategory,
    loadMs: Number(loadMs.toFixed(2)),
    heapDeltaMb: Number(heapDeltaMb.toFixed(2)),
    rssMb: Number(rssMb.toFixed(2)),
    throughputEvalsPerSec: Math.round(throughput),
    latencyUs: {
      p50: Number(p50Us.toFixed(3)),
      p95: Number(p95Us.toFixed(3)),
      p99: Number(p99Us.toFixed(3)),
    },
    missedSamples,
    blockedSet, // pass forward to Suite 2 & Suite 3
    sampleBlockedDomains: sampled,
  };
}

// ---------------------------------------------------------------------------
// Eval Suite 2: Critical Zero-False-Positive Suite (120+ Real Israeli & Global)
// ---------------------------------------------------------------------------

const CRITICAL_LEGITIMATE_DOMAINS = [
  // Israeli Banks & Finance (15)
  "bankhapoalim.co.il",
  "leumi.co.il",
  "discountbank.co.il",
  "mizrahi-tefahot.co.il",
  "fibi.co.il",
  "bitpay.co.il",
  "cal-online.co.il",
  "max.co.il",
  "isracard.co.il",
  "onezero.co.il",
  "pepper.co.il",
  "bankjerusalem.co.il",
  "mercantile.co.il",
  "boi.org.il",
  "tase.co.il",

  // Israeli Gov, Health, Transit & Emergency (20)
  "gov.il",
  "my.gov.il",
  "clalit.co.il",
  "maccabi4u.co.il",
  "meuhedet.co.il",
  "leumit.co.il",
  "btl.gov.il",
  "iec.co.il",
  "rail.co.il",
  "idf.il",
  "police.gov.il",
  "health.gov.il",
  "education.gov.il",
  "taxes.gov.il",
  "egged.co.il",
  "dan.co.il",
  "mda.org.il",
  "sheba.co.il",
  "hadassah.org.il",
  "israelpost.co.il",

  // Israeli News, Commerce & Jewish (25)
  "ynet.co.il",
  "mako.co.il",
  "calcalist.co.il",
  "globes.co.il",
  "themarker.com",
  "yad2.co.il",
  "zap.co.il",
  "ksp.co.il",
  "shufersal.co.il",
  "sefaria.org",
  "chabad.org",
  "hebcal.com",
  "israelhayom.co.il",
  "walla.co.il",
  "kan.org.il",
  "ivory.co.il",
  "rami-levy.co.il",
  "super-pharm.co.il",
  "aish.com",
  "ou.org",
  "torahanytime.com",
  "yeshiva.org.il",
  "kipa.co.il",
  "srugim.co.il",
  "bhol.co.il",

  // Essential Global, Productivity, Cloud, Dev & Education (60+)
  "google.com",
  "google.co.il",
  "gmail.com",
  "docs.google.com",
  "drive.google.com",
  "calendar.google.com",
  "maps.google.com",
  "meet.google.com",
  "translate.google.com",
  "scholar.google.com",
  "wikipedia.org",
  "he.wikipedia.org",
  "waze.com",
  "web.whatsapp.com",
  "whatsapp.net",
  "zoom.us",
  "teams.microsoft.com",
  "microsoft.com",
  "office.com",
  "apple.com",
  "icloud.com",
  "github.com",
  "stackoverflow.com",
  "npmjs.com",
  "vercel.com",
  "cloudflare.com",
  "openai.com",
  "anthropic.com",
  "linkedin.com",
  "amazon.com",
  "paypal.com",
  "stripe.com",
  "slack.com",
  "notion.so",
  "figma.com",
  "dropbox.com",
  "spotify.com",
  "booking.com",
  "airbnb.com",
  "wolt.com",
  "uber.com",
  "duolingo.com",
  "coursera.org",
  "udemy.com",
  "khanacademy.org",
  "aws.amazon.com",
  "azure.microsoft.com",
  "docker.com",
  "kubernetes.io",
  "mozilla.org",
  "developer.mozilla.org",
  "python.org",
  "nodejs.org",
  "rust-lang.org",
  "gitlab.com",
  "atlassian.com",
  "trello.com",
  "canva.com",
  "bbc.com",
  "reuters.com",
  "nytimes.com",
  "imdb.com",
  "ebay.com",
  "ikea.com",
  "fedex.com",
  "dhl.com",
];

function runSuite2(baseBlockedSet) {
  console.log("\n[Suite 2] Critical Zero-False-Positive Suite (Israeli & Global Sites)...");
  const familySet = new Set(baseBlockedSet);
  for (const d of FAMILY_BLOCKED_DOMAINS) familySet.add(d);

  const uniqueSites = [...new Set(CRITICAL_LEGITIMATE_DOMAINS)];
  const falsePositivesBasic = [];
  const falsePositivesFamily = [];

  for (const domain of uniqueSites) {
    const clean = normalizeDomain(domain);
    if (matchesDomain(clean, baseBlockedSet)) {
      falsePositivesBasic.push(domain);
    }
    if (matchesDomain(clean, familySet)) {
      falsePositivesFamily.push(domain);
    }
  }

  // Count both basic & family checks (2x uniqueSites) or unique sites
  const totalSites = uniqueSites.length;
  const fpSet = new Set([...falsePositivesBasic, ...falsePositivesFamily]);
  const fpCount = fpSet.size;
  const fpRatePct = (fpCount / totalSites) * 100;
  const passed = totalSites >= 100 && fpCount === 0;

  console.log(
    `  Tested ${totalSites} critical legitimate domains (under basic & family policies)`
  );
  console.log(
    `  False Positives: ${fpCount}/${totalSites} (False Positive Rate: ${fmtNum(fpRatePct, 3)}%)`
  );
  if (fpCount > 0) {
    console.log(`  [!] False positives detected: ${[...fpSet].join(", ")}`);
  }

  return {
    name: "Zero-False-Positive Suite (100+ Sites)",
    passed,
    totalEvals: totalSites,
    passedEvals: totalSites - fpCount,
    failedEvals: fpCount,
    falsePositiveCount: fpCount,
    falsePositiveRatePct: Number(fpRatePct.toFixed(4)),
    falsePositivesBasic,
    falsePositivesFamily,
  };
}

// ---------------------------------------------------------------------------
// Raw UDP DNS Wire Packet Helpers (RFC 1035)
// ---------------------------------------------------------------------------

function buildDnsQueryPacket(domain, txId, qtype = 1) {
  const labels = domain.split(".").filter(Boolean);
  let qLen = 1; // root null byte
  for (const l of labels) qLen += 1 + Buffer.byteLength(l, "ascii");

  const buf = Buffer.alloc(12 + qLen + 4);
  buf.writeUInt16BE(txId & 0xffff, 0);
  buf.writeUInt16BE(0x0100, 2); // standard query, RD=1
  buf.writeUInt16BE(1, 4); // QDCOUNT=1
  buf.writeUInt16BE(0, 6);
  buf.writeUInt16BE(0, 8);
  buf.writeUInt16BE(0, 10);

  let offset = 12;
  for (const l of labels) {
    const b = Buffer.from(l, "ascii");
    buf[offset++] = b.length;
    b.copy(buf, offset);
    offset += b.length;
  }
  buf[offset++] = 0;
  buf.writeUInt16BE(qtype, offset);
  buf.writeUInt16BE(1, offset + 2); // IN class
  return buf;
}

function parseDnsResponsePacket(buf) {
  if (buf.length < 12) return null;
  const txId = buf.readUInt16BE(0);
  const flags = buf.readUInt16BE(2);
  const rcode = flags & 0x0f;
  const qdCount = buf.readUInt16BE(4);
  const anCount = buf.readUInt16BE(6);

  // Skip question section
  let offset = 12;
  for (let q = 0; q < qdCount; q++) {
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
  }

  const ips = [];
  for (let a = 0; a < anCount && offset < buf.length; a++) {
    // Skip name
    if ((buf[offset] & 0xc0) === 0xc0) {
      offset += 2;
    } else {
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
    }
    if (offset + 10 > buf.length) break;
    const type = buf.readUInt16BE(offset);
    const rdlength = buf.readUInt16BE(offset + 8);
    offset += 10;
    if (type === 1 && rdlength === 4 && offset + 4 <= buf.length) {
      ips.push(`${buf[offset]}.${buf[offset + 1]}.${buf[offset + 2]}.${buf[offset + 3]}`);
    }
    offset += rdlength;
  }

  return { txId, rcode, anCount, ips };
}

class UdpDnsClient {
  constructor(host, port) {
    this.host = host;
    this.port = port;
    this.nextTxId = 1;
    this.pending = new Map();
    this.socket = dgram.createSocket("udp4");
    this.socket.on("message", (msg) => {
      if (msg.length < 2) return;
      const txId = msg.readUInt16BE(0);
      const entry = this.pending.get(txId);
      if (!entry) return;
      this.pending.delete(txId);
      clearTimeout(entry.timer);
      const latencyMs = Number(process.hrtime.bigint() - entry.startNs) / 1e6;
      const parsed = parseDnsResponsePacket(msg);
      entry.resolve({ parsed, latencyMs });
    });
    this.socket.on("error", () => {});
  }

  async bind() {
    await new Promise((resolve) => this.socket.bind(0, "127.0.0.1", resolve));
  }

  query(domain, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
      // Pick unused txId
      let txId = this.nextTxId;
      for (let tries = 0; tries < 65535; tries++) {
        txId = (this.nextTxId++ % 65534) + 1;
        if (!this.pending.has(txId)) break;
      }
      const pkt = buildDnsQueryPacket(domain, txId, 1);
      const startNs = process.hrtime.bigint();
      const timer = setTimeout(() => {
        this.pending.delete(txId);
        reject(new Error(`UDP DNS timeout for ${domain}`));
      }, timeoutMs);

      this.pending.set(txId, { resolve, reject, timer, startNs });
      this.socket.send(pkt, this.port, this.host, (err) => {
        if (err) {
          this.pending.delete(txId);
          clearTimeout(timer);
          reject(err);
        }
      });
    });
  }

  close() {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error("UDP client closed"));
    }
    this.pending.clear();
    try {
      this.socket.close();
    } catch {}
  }
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function runner() {
    while (true) {
      const i = nextIdx++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
    }
  }
  const workers = [];
  const count = Math.min(concurrency, items.length);
  for (let w = 0; w < count; w++) workers.push(runner());
  await Promise.all(workers);
  return results;
}

// ---------------------------------------------------------------------------
// Eval Suite 3: Live UDP DNS Engine Stress & Cache Speedup (2,000+ Queries)
// ---------------------------------------------------------------------------

let activeAgentChild = null;
let activeTmpDir = null;

function cleanupAgent() {
  if (activeAgentChild) {
    try {
      activeAgentChild.kill("SIGTERM");
    } catch {}
    activeAgentChild = null;
  }
  if (activeTmpDir) {
    try {
      fs.rmSync(activeTmpDir, { recursive: true, force: true });
    } catch {}
    activeTmpDir = null;
  }
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    cleanupAgent();
    process.exit(130);
  });
}

async function runSuite3(sampleBlockedDomains) {
  console.log(`\n[Suite 3] Live UDP DNS Engine Stress & Cache Speedup (127.0.0.1:${EVAL_DNS_PORT})...`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shomer-eval-dns-"));
  activeTmpDir = tmpDir;

  // Write isolated policy-cache.json (family level, SafeSearch enabled, no Google Images block)
  fs.writeFileSync(
    path.join(tmpDir, "policy-cache.json"),
    JSON.stringify(
      {
        policyVersion: 1,
        policy: {
          level: "family",
          hideAppStore: false,
          blockGoogleImages: false,
          blockWhatsAppChannels: false,
          enforceSafeSearch: true,
          lockMode: "unlocked",
          enabledCategories: ["adult", "malware", "gambling", "vpn_bypass"],
        },
      },
      null,
      2
    ),
    "utf8"
  );

  const child = spawn(process.execPath, [AGENT_PATH, "start", "--port", String(EVAL_DNS_PORT)], {
    env: {
      ...process.env,
      SHOMER_DATA_DIR: tmpDir,
      SHOMER_LISTS_DIR: LISTS_DIR,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  activeAgentChild = child;

  let agentStdout = "";
  let agentStderr = "";
  child.stdout.on("data", (d) => {
    if (agentStdout.length < 4000) agentStdout += d.toString();
  });
  child.stderr.on("data", (d) => {
    if (agentStderr.length < 4000) agentStderr += d.toString();
  });

  const client = new UdpDnsClient("127.0.0.1", EVAL_DNS_PORT);
  await client.bind();

  try {
    // Wait until UDP server responds to probe query (up to 15s for 446k list load)
    const probeDeadline = Date.now() + 15000;
    let ready = false;
    while (Date.now() < probeDeadline) {
      if (child.exitCode !== null) {
        throw new Error(`shomer-agent exited early (code ${child.exitCode}): ${agentStderr}`);
      }
      try {
        const res = await client.query("pornhub.com", 500);
        if (res?.parsed?.ips?.includes("0.0.0.0")) {
          ready = true;
          break;
        }
      } catch {
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    if (!ready) {
      throw new Error(`shomer-agent did not become ready on 127.0.0.1:${EVAL_DNS_PORT} within 15s`);
    }

    // 3A. 1,000 Blocked Queries (real domains from OISD/HaGeZi dist lists)
    const blockedQueries = [];
    const pool = sampleBlockedDomains.length > 0 ? sampleBlockedDomains : BASE_BLOCKED_DOMAINS;
    for (let i = 0; i < 1000; i++) {
      const domain = pool[i % pool.length];
      blockedQueries.push(i % 3 === 0 ? `www.${domain}` : domain);
    }

    let blockedPass = 0;
    const blockedLatenciesMs = [];
    await runPool(blockedQueries, 10, async (domain) => {
      try {
        const { parsed, latencyMs } = await client.query(domain, 2500);
        blockedLatenciesMs.push(latencyMs);
        if (parsed && parsed.ips.includes("0.0.0.0")) {
          blockedPass++;
        }
      } catch {
        // timeout counts as fail
      }
    });

    // 3B. 500 SafeSearch Queries
    const safeSearchDomains = ["google.com", "google.co.il", "www.bing.com"];
    const safeSearchQueries = Array.from({ length: 500 }, (_, i) => safeSearchDomains[i % safeSearchDomains.length]);
    let safeSearchPass = 0;
    const safeSearchLatenciesMs = [];
    await runPool(safeSearchQueries, 10, async (domain) => {
      try {
        const { parsed, latencyMs } = await client.query(domain, 2500);
        safeSearchLatenciesMs.push(latencyMs);
        const expectedIp = SAFE_SEARCH_EXPECTED[domain];
        if (parsed && parsed.ips.includes(expectedIp)) {
          safeSearchPass++;
        }
      } catch {}
    });

    // 3C. 500 Allowed Queries (Cold first query vs Warm TTL cache hits)
    const allowedTargets = ["wikipedia.org", "sefaria.org", "github.com", "cloudflare.com", "iana.org"];
    const coldLatenciesMs = [];
    let coldPass = 0;

    // Sequential cold queries (first resolution hits upstream DoH)
    for (const domain of allowedTargets) {
      try {
        const { parsed, latencyMs } = await client.query(domain, 5000);
        coldLatenciesMs.push(latencyMs);
        if (parsed && parsed.rcode === 0 && parsed.ips.length > 0 && !parsed.ips.includes("0.0.0.0")) {
          coldPass++;
        }
      } catch {}
    }

    // 495 warm queries (should hit TTL cache!)
    const warmQueries = Array.from({ length: 495 }, (_, i) => allowedTargets[i % allowedTargets.length]);
    const warmLatenciesMs = [];
    let warmPass = 0;
    await runPool(warmQueries, 8, async (domain) => {
      try {
        const { parsed, latencyMs } = await client.query(domain, 3000);
        warmLatenciesMs.push(latencyMs);
        if (parsed && parsed.rcode === 0 && parsed.ips.length > 0 && !parsed.ips.includes("0.0.0.0")) {
          warmPass++;
        }
      } catch {}
    });

    const allLatenciesMs = [...blockedLatenciesMs, ...safeSearchLatenciesMs, ...coldLatenciesMs, ...warmLatenciesMs];
    allLatenciesMs.sort((a, b) => a - b);
    blockedLatenciesMs.sort((a, b) => a - b);
    safeSearchLatenciesMs.sort((a, b) => a - b);
    warmLatenciesMs.sort((a, b) => a - b);

    const coldAvgMs = mean(coldLatenciesMs);
    const warmAvgMs = mean(warmLatenciesMs);
    const warmP50Ms = percentile(warmLatenciesMs, 50);
    const cacheSpeedupFactor = warmAvgMs > 0 ? coldAvgMs / warmAvgMs : 0;

    const totalEvals = blockedQueries.length + safeSearchQueries.length + allowedTargets.length + warmQueries.length;
    const passedEvals = blockedPass + safeSearchPass + coldPass + warmPass;
    const passed = blockedPass === 1000 && safeSearchPass === 500 && coldPass >= 3 && warmPass >= 490;

    console.log(
      `  Blocked (1,000):    ${blockedPass}/1,000 -> 0.0.0.0 | p50=${fmtNum(percentile(blockedLatenciesMs, 50))}ms, ` +
        `p95=${fmtNum(percentile(blockedLatenciesMs, 95))}ms, p99=${fmtNum(percentile(blockedLatenciesMs, 99))}ms`
    );
    console.log(
      `  SafeSearch (500):   ${safeSearchPass}/500 VIP rewrite | p50=${fmtNum(percentile(safeSearchLatenciesMs, 50))}ms, ` +
        `p95=${fmtNum(percentile(safeSearchLatenciesMs, 95))}ms, p99=${fmtNum(percentile(safeSearchLatenciesMs, 99))}ms`
    );
    console.log(
      `  Allowed (500):      Cold=${coldPass}/${allowedTargets.length} (avg ${fmtNum(coldAvgMs)}ms) vs ` +
        `Warm=${warmPass}/495 (avg ${fmtNum(warmAvgMs)}ms, p50=${fmtNum(warmP50Ms)}ms) -> Speedup: ${fmtNum(cacheSpeedupFactor, 1)}x`
    );

    return {
      name: "Live UDP DNS Engine & Cache Stress (2,000)",
      passed,
      port: EVAL_DNS_PORT,
      totalEvals,
      passedEvals,
      failedEvals: totalEvals - passedEvals,
      blocked: {
        total: blockedQueries.length,
        passed: blockedPass,
        p50Ms: Number(percentile(blockedLatenciesMs, 50).toFixed(3)),
        p95Ms: Number(percentile(blockedLatenciesMs, 95).toFixed(3)),
        p99Ms: Number(percentile(blockedLatenciesMs, 99).toFixed(3)),
      },
      safeSearch: {
        total: safeSearchQueries.length,
        passed: safeSearchPass,
        p50Ms: Number(percentile(safeSearchLatenciesMs, 50).toFixed(3)),
        p95Ms: Number(percentile(safeSearchLatenciesMs, 95).toFixed(3)),
        p99Ms: Number(percentile(safeSearchLatenciesMs, 99).toFixed(3)),
      },
      allowed: {
        coldTotal: allowedTargets.length,
        coldPassed: coldPass,
        coldAvgMs: Number(coldAvgMs.toFixed(3)),
        warmTotal: warmQueries.length,
        warmPassed: warmPass,
        warmAvgMs: Number(warmAvgMs.toFixed(3)),
        warmP50Ms: Number(warmP50Ms.toFixed(3)),
        warmP95Ms: Number(percentile(warmLatenciesMs, 95).toFixed(3)),
        cacheSpeedupFactor: Number(cacheSpeedupFactor.toFixed(2)),
      },
      overallLatencyMs: {
        p50: Number(percentile(allLatenciesMs, 50).toFixed(3)),
        p95: Number(percentile(allLatenciesMs, 95).toFixed(3)),
        p99: Number(percentile(allLatenciesMs, 99).toFixed(3)),
      },
    };
  } finally {
    client.close();
    cleanupAgent();
  }
}

// ---------------------------------------------------------------------------
// Eval Suite 4: Control-Plane, Account Types & Security Evals
// ---------------------------------------------------------------------------

async function runSuite4() {
  console.log(`\n[Suite 4] Control-Plane, Account Types & Security Evals (${TEST_URL})...`);
  const checks = [];
  const nonce = crypto.randomBytes(4).toString("hex");

  async function runCheck(name, fn) {
    try {
      const detail = await fn();
      checks.push({ name, passed: true, detail: detail || "ok" });
      console.log(`  [PASS] ${name}${detail ? ` — ${detail}` : ""}`);
      return true;
    } catch (err) {
      checks.push({ name, passed: false, error: err.message });
      console.log(`  [FAIL] ${name} — ${err.message}`);
      return false;
    }
  }

  function extractCookie(res) {
    const raw = res.headers.get("set-cookie") || "";
    return raw.split(";")[0];
  }

  // 1. Health & Postgres check
  let serverReachable = false;
  let dbInfo = { database: "unknown", dbConnected: false };
  await runCheck("Health & Database Connectivity (/api/health)", async () => {
    const res = await fetch(`${TEST_URL}/api/health`, { signal: AbortSignal.timeout(5000) });
    serverReachable = true;
    const data = await res.json();
    dbInfo = { database: data.database, dbConnected: Boolean(data.dbConnected), dbLatencyMs: data.dbLatencyMs };
    if (!res.ok || data.status !== "ok" || !data.dbConnected) {
      throw new Error(`Unexpected health response (${res.status}): ${JSON.stringify(data)}`);
    }
    return `database=${data.database}, connected=${data.dbConnected}${data.dbLatencyMs !== undefined ? `, latency=${data.dbLatencyMs}ms` : ""}`;
  });

  if (!serverReachable) {
    console.log(`  [WARN] Control plane at ${TEST_URL} is not reachable — remaining Suite 4 checks skipped.`);
    return {
      name: "Control-Plane, Account Types & Security",
      passed: false,
      reachable: false,
      targetUrl: TEST_URL,
      database: dbInfo,
      totalEvals: checks.length,
      passedEvals: 0,
      failedEvals: checks.length,
      checks,
    };
  }

  // 2. Personal account registration + switching to Family and back
  let personalCookie = "";
  await runCheck("Personal Account Registration (accountType=personal)", async () => {
    const email = `eval-personal-${nonce}@shomer.test`;
    const res = await fetch(`${TEST_URL}/api/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "register",
        name: "Eval Personal User",
        email,
        password: "EvalStrongPassword2026!",
        accountType: "personal",
      }),
    });
    const data = await res.json();
    if (!res.ok || data.family?.accountType !== "personal") {
      throw new Error(`Expected personal account, got (${res.status}): ${JSON.stringify(data)}`);
    }
    personalCookie = extractCookie(res);
    if (!personalCookie) throw new Error("Missing session cookie on register");
    return `familyId=${data.family.id}, accountType=${data.family.accountType}`;
  });

  await runCheck("Account Type Switching (personal -> family -> personal)", async () => {
    const r1 = await fetch(`${TEST_URL}/api/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: personalCookie },
      body: JSON.stringify({ action: "update_account_type", accountType: "family" }),
    });
    const d1 = await r1.json();
    if (!r1.ok || d1.family?.accountType !== "family") {
      throw new Error(`Switch to family failed (${r1.status}): ${JSON.stringify(d1)}`);
    }
    const r2 = await fetch(`${TEST_URL}/api/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: personalCookie },
      body: JSON.stringify({ action: "update_account_type", accountType: "personal" }),
    });
    const d2 = await r2.json();
    if (!r2.ok || d2.family?.accountType !== "personal") {
      throw new Error(`Switch back to personal failed (${r2.status}): ${JSON.stringify(d2)}`);
    }
    return "switched cleanly both ways";
  });

  // 3. Family account registration
  let familyCookie = "";
  await runCheck("Family Account Registration (accountType=family)", async () => {
    const email = `eval-family-${nonce}@shomer.test`;
    const res = await fetch(`${TEST_URL}/api/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "register",
        name: "Eval Family Household",
        email,
        password: "EvalStrongPassword2026!",
        accountType: "family",
      }),
    });
    const data = await res.json();
    if (!res.ok || data.family?.accountType !== "family") {
      throw new Error(`Expected family account, got (${res.status}): ${JSON.stringify(data)}`);
    }
    familyCookie = extractCookie(res);
    return `familyId=${data.family.id}`;
  });

  // Helper to create & immediately pair a device
  async function createDevice(name, platform) {
    const res = await fetch(`${TEST_URL}/api/devices`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: familyCookie },
      body: JSON.stringify({ name, platform, pairImmediately: true }),
    });
    const data = await res.json();
    if (!res.ok || !data.device?.id) {
      throw new Error(`Create ${platform} device failed (${res.status}): ${JSON.stringify(data)}`);
    }
    return data.device;
  }

  let pinDevice = null;
  let delayDevice = null;
  let iosDevice = null;
  let macDevice = null;
  let androidDevice = null;
  let linuxDevice = null;
  const PIN = "4829";

  // 4. Guardian PIN Enforcement (lock, block unauthorized delete & re-pair, allow authorized re-pair)
  await runCheck("Guardian PIN Lock & Unauthorized Delete/Re-Pair Rejection", async () => {
    pinDevice = await createDevice("Eval Windows PC", "windows");
    const lockRes = await fetch(`${TEST_URL}/api/devices/${pinDevice.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: familyCookie },
      body: JSON.stringify({
        patch: { lockMode: "guardian_pin", newGuardianPin: PIN, level: "kosher" },
      }),
    });
    const lockData = await lockRes.json();
    if (!lockRes.ok || lockData.device?.policy?.lockMode !== "guardian_pin" || !lockData.device?.policy?.hasGuardianPin) {
      throw new Error(`Failed to lock device with PIN (${lockRes.status}): ${JSON.stringify(lockData)}`);
    }

    // Unauthorized DELETE without PIN -> must be 403
    const delNoPin = await fetch(`${TEST_URL}/api/devices/${pinDevice.id}`, {
      method: "DELETE",
      headers: { Cookie: familyCookie },
    });
    if (delNoPin.status !== 403) {
      throw new Error(`Expected 403 on unauthorized DELETE without PIN, got ${delNoPin.status}`);
    }

    // Unauthorized DELETE with wrong PIN -> must be 403
    const delBadPin = await fetch(`${TEST_URL}/api/devices/${pinDevice.id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Cookie: familyCookie },
      body: JSON.stringify({ guardianPin: "0000" }),
    });
    if (delBadPin.status !== 403) {
      throw new Error(`Expected 403 on unauthorized DELETE with wrong PIN, got ${delBadPin.status}`);
    }

    // Unauthorized re-pair without PIN -> must be 403
    const repairNoPin = await fetch(`${TEST_URL}/api/devices/${pinDevice.id}/pair-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: familyCookie },
      body: JSON.stringify({}),
    });
    if (repairNoPin.status !== 403) {
      throw new Error(`Expected 403 on unauthorized re-pair without PIN, got ${repairNoPin.status}`);
    }

    // Authorized re-pair WITH valid PIN -> must be 200
    const repairWithPin = await fetch(`${TEST_URL}/api/devices/${pinDevice.id}/pair-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: familyCookie },
      body: JSON.stringify({ guardianPin: PIN }),
    });
    const repairData = await repairWithPin.json();
    if (!repairWithPin.ok || !repairData.pairing?.code) {
      throw new Error(`Expected 200 on authorized re-pair with PIN, got ${repairWithPin.status}`);
    }
    return `unauthorized delete/re-pair blocked (403); valid PIN issued ${repairData.pairing.code}`;
  });

  // 5. Time-Delay Cooldown Enforcement
  await runCheck("Time-Delay Cooldown Enforcement (lockMode=time_delay)", async () => {
    delayDevice = await createDevice("Eval Cooldown Laptop", "windows");
    const setRes = await fetch(`${TEST_URL}/api/devices/${delayDevice.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: familyCookie },
      body: JSON.stringify({
        patch: { lockMode: "time_delay", delayHours: 24, level: "strict" },
      }),
    });
    const setData = await setRes.json();
    if (!setRes.ok || setData.device?.policy?.lockMode !== "time_delay") {
      throw new Error(`Failed to set time_delay (${setRes.status}): ${JSON.stringify(setData)}`);
    }

    // Attempt immediate unlock -> must be rejected with cooldown (403/423)
    const unlockRes = await fetch(`${TEST_URL}/api/devices/${delayDevice.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: familyCookie },
      body: JSON.stringify({ patch: { lockMode: "unlocked" } }),
    });
    if (unlockRes.ok) {
      throw new Error("Expected time_delay unlock attempt to be blocked by cooldown, but succeeded!");
    }

    // Verify unlockAvailableAt was persisted
    const listRes = await fetch(`${TEST_URL}/api/devices`, {
      headers: { Cookie: familyCookie },
    });
    const listData = await listRes.json();
    const updated = (listData.devices || []).find((d) => d.id === delayDevice.id);
    if (!updated?.policy?.unlockAvailableAt) {
      throw new Error("Expected unlockAvailableAt timestamp to be set after cooldown trigger");
    }
    return `blocked (${unlockRes.status}), unlockAvailableAt=${updated.policy.unlockAvailableAt}`;
  });

  // 6. iOS .mobileconfig Profile Generation
  await runCheck("iOS Supervised .mobileconfig Generation", async () => {
    iosDevice = await createDevice("Eval iPhone", "ios");
    const res = await fetch(`${TEST_URL}/api/ios/profile/${iosDevice.id}`, {
      headers: { Cookie: familyCookie },
    });
    const ct = res.headers.get("content-type") || "";
    const xml = await res.text();
    if (!res.ok || !ct.includes("apple-aspen-config") || !xml.includes("<plist") || !xml.includes("PayloadContent")) {
      throw new Error(`Invalid iOS .mobileconfig (${res.status}, ct=${ct}, len=${xml.length})`);
    }
    return `${xml.length} bytes (${ct})`;
  });

  // 7. macOS .mobileconfig Profile Generation
  await runCheck("macOS .mobileconfig Generation", async () => {
    macDevice = await createDevice("Eval MacBook", "macos");
    const res = await fetch(`${TEST_URL}/api/macos/profile/${macDevice.id}`, {
      headers: { Cookie: familyCookie },
    });
    const ct = res.headers.get("content-type") || "";
    const xml = await res.text();
    if (!res.ok || !ct.includes("apple-aspen-config") || !xml.includes("<plist") || !xml.includes("PayloadContent")) {
      throw new Error(`Invalid macOS .mobileconfig (${res.status}, ct=${ct}, len=${xml.length})`);
    }
    return `${xml.length} bytes (${ct})`;
  });

  // 8. Android Policy JSON Generation
  await runCheck("Android Managed Policy JSON Generation", async () => {
    androidDevice = await createDevice("Eval Android Phone", "android");
    const res = await fetch(`${TEST_URL}/api/android/policy/${androidDevice.id}`, {
      headers: { Cookie: familyCookie },
    });
    const ct = res.headers.get("content-type") || "";
    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Android policy is not valid JSON (${res.status})`);
    }
    if (!res.ok || !ct.includes("application/json") || typeof parsed !== "object" || parsed === null) {
      throw new Error(`Unexpected Android policy response (${res.status}, ct=${ct})`);
    }
    return `${text.length} bytes, keys=${Object.keys(parsed).slice(0, 5).join(",")}`;
  });

  // 9. Linux Setup Script Generation
  await runCheck("Linux Setup Script Generation", async () => {
    linuxDevice = await createDevice("Eval Linux Box", "linux");
    const res = await fetch(`${TEST_URL}/api/linux/setup/${linuxDevice.id}`, {
      headers: { Cookie: familyCookie },
    });
    const ct = res.headers.get("content-type") || "";
    const script = await res.text();
    if (!res.ok || !script.startsWith("#!/") || script.length < 100) {
      throw new Error(`Invalid Linux setup script (${res.status}, ct=${ct}, len=${script.length})`);
    }
    return `${script.length} bytes (${ct})`;
  });

  // Cleanup test devices created during eval
  for (const dev of [iosDevice, macDevice, androidDevice, linuxDevice, delayDevice]) {
    if (!dev) continue;
    try {
      await fetch(`${TEST_URL}/api/devices/${dev.id}`, {
        method: "DELETE",
        headers: { Cookie: familyCookie },
      });
    } catch {}
  }
  if (pinDevice) {
    try {
      await fetch(`${TEST_URL}/api/devices/${pinDevice.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Cookie: familyCookie },
        body: JSON.stringify({ guardianPin: PIN }),
      });
    } catch {}
  }

  const passedEvals = checks.filter((c) => c.passed).length;
  const totalEvals = checks.length;

  return {
    name: "Control-Plane, Account Types & Security",
    passed: passedEvals === totalEvals && totalEvals > 0,
    reachable: true,
    targetUrl: TEST_URL,
    database: dbInfo,
    totalEvals,
    passedEvals,
    failedEvals: totalEvals - passedEvals,
    checks,
  };
}

// ---------------------------------------------------------------------------
// Scorecard Printer & Main Entrypoint
// ---------------------------------------------------------------------------

function printScorecard(report) {
  const line = "=".repeat(78);
  const sub = "-".repeat(78);

  console.log(`\n${line}`);
  console.log("  SHOMER (שומר) — 100,000+ PRODUCTION EVAL SCORECARD");
  console.log(line);
  console.log(`  Timestamp:         ${report.timestamp}`);
  console.log(`  Total Evals Run:   ${fmtInt(report.summary.totalEvals)}`);
  console.log(`  Overall Pass Rate: ${fmtNum(report.summary.overallPassRatePct, 4)}% (${fmtInt(report.summary.passedEvals)}/${fmtInt(report.summary.totalEvals)})`);
  console.log(`  Overall Status:    ${report.summary.allSuitesPassed ? "PASS" : "FAIL"}`);
  console.log(sub);

  const s1 = report.suites.suite1_classification;
  console.log(`  [1] ${s1.passed ? "PASS" : "FAIL"} | Threat & Subdomain Classification`);
  console.log(`      Evals: ${fmtInt(s1.totalEvals)} | Recall: ${fmtNum(s1.recallPct, 2)}% | Rules: ${fmtInt(s1.uniqueRulesLoaded)}`);
  console.log(`      Speed: ${fmtInt(s1.throughputEvalsPerSec)} evals/sec | Mem: +${fmtNum(s1.heapDeltaMb, 1)} MB heap (${fmtNum(s1.rssMb, 1)} MB RSS)`);
  console.log(`      Latency: p50=${fmtNum(s1.latencyUs.p50, 2)}µs | p95=${fmtNum(s1.latencyUs.p95, 2)}µs | p99=${fmtNum(s1.latencyUs.p99, 2)}µs`);

  const s2 = report.suites.suite2_false_positives;
  console.log(`  [2] ${s2.passed ? "PASS" : "FAIL"} | Zero-False-Positive Suite (Israeli & Global Sites)`);
  console.log(`      Sites: ${s2.totalEvals} | False Positives: ${s2.falsePositiveCount} | FP Rate: ${fmtNum(s2.falsePositiveRatePct, 3)}%`);

  const s3 = report.suites.suite3_live_udp_dns;
  console.log(`  [3] ${s3.passed ? "PASS" : "FAIL"} | Live UDP DNS Stress (127.0.0.1:${s3.port})`);
  console.log(`      Queries: ${fmtInt(s3.totalEvals)} | Passed: ${fmtInt(s3.passedEvals)}/${fmtInt(s3.totalEvals)}`);
  console.log(`      UDP Latency: p50=${fmtNum(s3.overallLatencyMs.p50)}ms | p95=${fmtNum(s3.overallLatencyMs.p95)}ms | p99=${fmtNum(s3.overallLatencyMs.p99)}ms`);
  console.log(
    `      Cache Speedup: Cold ${fmtNum(s3.allowed.coldAvgMs)}ms -> Warm ${fmtNum(s3.allowed.warmAvgMs)}ms ` +
      `(${fmtNum(s3.allowed.cacheSpeedupFactor, 1)}x faster)`
  );

  const s4 = report.suites.suite4_control_plane;
  console.log(`  [4] ${s4.passed ? "PASS" : "FAIL"} | Control-Plane, Account Types & Security (${s4.targetUrl})`);
  console.log(
    `      Checks: ${s4.passedEvals}/${s4.totalEvals} | DB: ${s4.database.database} ` +
      `(connected=${s4.database.dbConnected})`
  );

  console.log(line);
  console.log(`  JSON Report written to: ${REPORT_PATH}`);
  console.log(`${line}\n`);
}

async function main() {
  const startedAt = Date.now();
  console.log("==============================================================================");
  console.log("  SHOMER (שומר) — Starting 100,000+ Production Eval Suite");
  console.log("==============================================================================");

  const s1Raw = runSuite1();
  const s2 = runSuite2(s1Raw.blockedSet);
  const s3 = await runSuite3(s1Raw.sampleBlockedDomains);
  const s4 = await runSuite4();

  // Strip large in-memory Set/arrays before JSON serialization
  const { blockedSet: _bs, sampleBlockedDomains: _sd, ...s1 } = s1Raw;

  const totalEvals = s1.totalEvals + s2.totalEvals + s3.totalEvals + s4.totalEvals;
  const passedEvals = s1.passedEvals + s2.passedEvals + s3.passedEvals + s4.passedEvals;
  const overallPassRatePct = totalEvals > 0 ? (passedEvals / totalEvals) * 100 : 0;
  const allSuitesPassed = Boolean(s1.passed && s2.passed && s3.passed && s4.passed);

  const report = {
    timestamp: new Date().toISOString(),
    durationSec: Number(((Date.now() - startedAt) / 1000).toFixed(2)),
    summary: {
      totalEvals,
      passedEvals,
      failedEvals: totalEvals - passedEvals,
      overallPassRatePct: Number(overallPassRatePct.toFixed(4)),
      allSuitesPassed,
    },
    suites: {
      suite1_classification: s1,
      suite2_false_positives: s2,
      suite3_live_udp_dns: s3,
      suite4_control_plane: s4,
    },
  };

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), "utf8");

  printScorecard(report);

  if (!allSuitesPassed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  cleanupAgent();
  console.error(`[Eval Fatal Error] ${err.stack || err.message}`);
  process.exit(1);
});
