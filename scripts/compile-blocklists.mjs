#!/usr/bin/env node
/**
 * Clean-Room Open-Source Blocklist Pack Compiler (ADR-0032 Phase 1).
 *
 * Fetches raw factual domain lists from community maintainers (HaGeZi, OISD),
 * normalizes & deduplicates them, verifies canary safety checks (must never
 * block Israeli essentials like dirshu.co.il / gov.il / google.com), writes
 * compact gzipped packs + SHA-256 manifest.json for $0 GitHub Release delivery.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const OUT_DIR = path.resolve(process.cwd(), "dist/blocklists");

const FEEDS = [
  {
    category: "nsfw",
    fileName: "nsfw.txt.gz",
    sourceName: "HaGeZi NSFW",
    sourceUrl: "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/nsfw-onlydomains.txt",
    mustBlock: ["pornhub.com", "xvideos.com"],
  },
  {
    category: "gambling",
    fileName: "gambling.txt.gz",
    sourceName: "HaGeZi Gambling + Israeli Betting Supplement",
    sourceUrl: "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/gambling-onlydomains.txt",
    extraDomains: [
      "winner.co.il",
      "toto.org.il",
      "winnerline.co.il",
      "7xl.com",
      "ggpoker.co.il",
      "polymarket.com",
      "kalshi.com",
    ],
    mustBlock: ["bet365.com", "winner.co.il", "toto.org.il", "pokerstars.com", "stake.com"],
  },
  {
    category: "malware_tif",
    fileName: "malware_tif.txt.gz",
    sourceName: "HaGeZi Threat Intelligence Feeds (Mini)",
    sourceUrl: "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt",
    mustBlock: [],
  },
  {
    category: "bypass_doh_vpn",
    fileName: "bypass_doh_vpn.txt.gz",
    sourceName: "HaGeZi Encrypted DNS / VPN / Proxy Bypass",
    sourceUrl: "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/doh-vpn-proxy-bypass-onlydomains.txt",
    mustBlock: ["dns.google"],
  },
  {
    category: "ads_oisd",
    fileName: "ads_oisd.txt.gz",
    sourceName: "OISD Small (Zero-Breakage Ads & Trackers)",
    sourceUrl: "https://small.oisd.nl/domainswild2",
    mustBlock: ["pagead2.googlesyndication.com"],
  },
  {
    category: "native_telemetry",
    fileName: "native_telemetry.txt.gz",
    sourceName: "HaGeZi Native OS Trackers (Windows/Office, Apple, Samsung, Xiaomi)",
    sourceUrl: "https://github.com/hagezi/dns-blocklists#native",
    sourceUrls: [
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/native.winoffice-onlydomains.txt",
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/native.apple-onlydomains.txt",
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/native.samsung-onlydomains.txt",
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/native.xiaomi-onlydomains.txt",
    ],
    mustBlock: ["vortex.data.microsoft.com"],
  },
  {
    category: "nrd_crypto",
    fileName: "nrd_crypto.txt.gz",
    sourceName: "HaGeZi Threat Intelligence & Cryptojacking / NRD Protection",
    sourceUrl: "https://github.com/hagezi/dns-blocklists#tif",
    sourceUrls: [
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt",
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/fake-onlydomains.txt",
    ],
    mustBlock: [],
  },
];

const MUST_ALLOW = [
  "dirshu.co.il",
  "gov.il",
  "google.com",
  "google.co.il",
  "whatsapp.net",
  "shomer-plus.onrender.com",
];

const DOMAIN_REGEX =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/;

function normalizeLine(raw) {
  let line = raw.trim();
  if (!line || line.startsWith("#") || line.startsWith("!")) return null;
  const hashIdx = line.indexOf("#");
  if (hashIdx !== -1) line = line.slice(0, hashIdx).trim();
  if (line.startsWith("*.")) line = line.slice(2);
  line = line.toLowerCase().replace(/\.+$/, "");
  if (!DOMAIN_REGEX.test(line)) return null;
  return line;
}

function isMatched(domain, set) {
  if (set.has(domain)) return true;
  let dot = domain.indexOf(".");
  while (dot !== -1) {
    const parent = domain.slice(dot + 1);
    if (parent.includes(".") && set.has(parent)) return true;
    dot = domain.indexOf(".", dot + 1);
  }
  return false;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const packs = [];
  let totalDomains = 0;

  for (const feed of FEEDS) {
    console.log(`Fetching ${feed.sourceName}...`);
    const urls = Array.isArray(feed.sourceUrls) ? feed.sourceUrls : [feed.sourceUrl];
    const set = new Set();

    for (const url of urls) {
      const res = await fetch(url, {
        headers: { "User-Agent": "ShomerPlus-BlocklistCompiler/1.0 (+https://github.com/Shomer-Plus/shomer)" },
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch ${feed.sourceName} (${url}): HTTP ${res.status}`);
      }
      const text = await res.text();
      for (const raw of text.split(/\r?\n/)) {
        const d = normalizeLine(raw);
        if (d) set.add(d);
      }
    }

    for (const extra of feed.extraDomains ?? []) {
      const d = normalizeLine(extra);
      if (d) set.add(d);
    }

    // Safety guard: never allow any essential domain into a blocklist pack
    for (const safe of MUST_ALLOW) {
      set.delete(safe);
      if (isMatched(safe, set)) {
        throw new Error(`Safety canary failed: ${safe} matched in ${feed.category}`);
      }
    }

    for (const canary of feed.mustBlock) {
      if (!isMatched(canary, set)) {
        throw new Error(`Block canary missing: ${canary} not found in ${feed.category}`);
      }
    }

    const sorted = Array.from(set).sort().join("\n") + "\n";
    const gz = zlib.gzipSync(Buffer.from(sorted, "utf8"), { level: 9 });
    const sha256 = crypto.createHash("sha256").update(gz).digest("hex");

    fs.writeFileSync(path.join(OUT_DIR, feed.fileName), gz);
    totalDomains += set.size;
    packs.push({
      category: feed.category,
      fileName: feed.fileName,
      domainCount: set.size,
      gzipBytes: gz.length,
      sha256,
      sourceName: feed.sourceName,
      sourceUrl: feed.sourceUrl,
    });
    console.log(
      `  ✓ ${feed.category}: ${set.size.toLocaleString()} domains (${(gz.length / 1024).toFixed(1)} KB gz)`
    );
  }

  const manifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    totalDomains,
    packs,
  };

  fs.writeFileSync(
    path.join(OUT_DIR, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n"
  );
  console.log(`\nCompiled ${packs.length} packs (${totalDomains.toLocaleString()} total domains) -> ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
