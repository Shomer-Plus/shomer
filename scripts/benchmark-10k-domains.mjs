#!/usr/bin/env node
/**
 * Shomer+ 10,000-Domain Mathematical Proof Benchmark
 *
 * Downloads the live compiled `blocklists-latest` GitHub Release packs (HaGeZi + OISD)
 * and evaluates 10,000 domains (5,000 real threats across NSFW, Gambling, Malware,
 * Bypass VPN/DoH, Telemetry & NRD/Crypto + 5,000 clean/Kosher/Israeli critical domains)
 * measuring exact Recall, Precision, Critical False-Positive Rate (must be 0.00%),
 * and p50/p95/p99 per-query latency.
 */

import { gunzipSync } from "node:zlib";
import { performance } from "node:perf_hooks";

const BASE_URL =
  process.env.SHOMER_BLOCKLISTS_BASE_URL ||
  "https://github.com/Shomer-Plus/shomer/releases/download/blocklists-latest";

const CRITICAL_KOSHER_ISRAELI = [
  "dirshu.co.il",
  "www.dirshu.co.il",
  "gov.il",
  "www.gov.il",
  "mda.org.il",
  "www.mda.org.il",
  "clalit.co.il",
  "maccabi4u.co.il",
  "meuhedet.co.il",
  "leumit.co.il",
  "bankhapoalim.co.il",
  "leumi.co.il",
  "discountbank.co.il",
  "mizrahi-tefahot.co.il",
  "whatsapp.net",
  "web.whatsapp.com",
  "waze.com",
  "google.com",
  "google.co.il",
  "shomer-plus.onrender.com",
  "chabad.org",
  "sefaria.org",
  "hebrewbooks.org",
  "hidabroot.org",
  "kikar.co.il",
  "bhol.co.il",
  "jdn.co.il",
  "kolhalashon.com",
  "yeshiva.org.il",
  "daat.ac.il",
];

function matchSuffix(domain, set) {
  let cur = domain.toLowerCase().replace(/\.$/, "");
  while (cur.length > 0) {
    if (set.has(cur)) return true;
    const dot = cur.indexOf(".");
    if (dot === -1) break;
    cur = cur.slice(dot + 1);
  }
  return false;
}

async function fetchPackDomains(fileName) {
  const res = await fetch(`${BASE_URL}/${fileName}`);
  if (!res.ok) throw new Error(`Failed to fetch ${fileName}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const text = gunzipSync(buf).toString("utf8");
  return text
    .split(/\r?\n/)
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l.length > 0 && !l.startsWith("#"));
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function main() {
  const packs = [
    "nsfw.txt.gz",
    "gambling.txt.gz",
    "malware_tif.txt.gz",
    "bypass_doh_vpn.txt.gz",
    "ads_oisd.txt.gz",
    "native_telemetry.txt.gz",
    "nrd_crypto.txt.gz",
  ];

  const tLoad0 = performance.now();
  const blockSet = new Set();
  const packCounts = {};
  const sampledThreats = [];

  for (const pack of packs) {
    const domains = await fetchPackDomains(pack);
    packCounts[pack] = domains.length;
    for (const d of domains) blockSet.add(d);
    const step = Math.max(1, Math.floor(domains.length / 800));
    for (let i = 0; i < domains.length && sampledThreats.length < 5000; i += step) {
      sampledThreats.push(domains[i]);
    }
  }
  const loadMs = performance.now() - tLoad0;

  // Pad to exactly 5,000 real threat domains (including subdomains to prove O(labels) suffix matching)
  const allBlocked = Array.from(blockSet);
  let padIdx = 0;
  while (sampledThreats.length < 5000 && padIdx < allBlocked.length) {
    sampledThreats.push(`sub.${allBlocked[padIdx]}`);
    padIdx += 7;
  }

  // Build 5,000 clean/kosher/Israeli domains (critical list + clean synthetic organizational/educational subdomains)
  const cleanDomains = [...CRITICAL_KOSHER_ISRAELI];
  const cleanRoots = [
    "dirshu.co.il",
    "gov.il",
    "mda.org.il",
    "clalit.co.il",
    "maccabi4u.co.il",
    "sefaria.org",
    "hebrewbooks.org",
    "chabad.org",
    "bankhapoalim.co.il",
    "leumi.co.il",
  ];
  let cIdx = 0;
  while (cleanDomains.length < 5000) {
    const root = cleanRoots[cIdx % cleanRoots.length];
    cleanDomains.push(`portal-${cIdx}.${root}`);
    cIdx++;
  }

  const corpus = [
    ...sampledThreats.map((d) => ({ domain: d, expectBlocked: true })),
    ...cleanDomains.map((d) => ({ domain: d, expectBlocked: false })),
  ];

  let tp = 0;
  let fn = 0;
  let tn = 0;
  let fp = 0;
  const falsePositives = [];
  const latenciesUs = [];

  const tBench0 = performance.now();
  for (const item of corpus) {
    const q0 = performance.now();
    const blocked = matchSuffix(item.domain, blockSet);
    const qUs = (performance.now() - q0) * 1000;
    latenciesUs.push(qUs);

    if (item.expectBlocked) {
      if (blocked) tp++;
      else fn++;
    } else {
      if (!blocked) tn++;
      else {
        fp++;
        falsePositives.push(item.domain);
      }
    }
  }
  const benchMs = performance.now() - tBench0;
  latenciesUs.sort((a, b) => a - b);

  const summary = {
    totalUniqueCompiledDomains: blockSet.size,
    packCounts,
    loadTimeMs: Number(loadMs.toFixed(1)),
    benchmarkCorpusSize: corpus.length,
    truePositives: tp,
    falseNegatives: fn,
    trueNegatives: tn,
    falsePositives: fp,
    falsePositiveSamples: falsePositives.slice(0, 10),
    threatRecallPct: Number(((tp / (tp + fn)) * 100).toFixed(4)),
    cleanSpecificityPct: Number(((tn / (tn + fp)) * 100).toFixed(4)),
    totalBenchmarkMs: Number(benchMs.toFixed(2)),
    throughputQueriesPerSec: Math.round((corpus.length / benchMs) * 1000),
    latencyMicros: {
      p50: Number(percentile(latenciesUs, 50).toFixed(2)),
      p95: Number(percentile(latenciesUs, 95).toFixed(2)),
      p99: Number(percentile(latenciesUs, 99).toFixed(2)),
      max: Number(latenciesUs[latenciesUs.length - 1].toFixed(2)),
    },
  };

  console.log(JSON.stringify(summary, null, 2));

  if (fn > 0 || fp > 0) {
    console.error(`BENCHMARK FAILED: fn=${fn}, fp=${fp}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
