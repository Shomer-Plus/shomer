import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const SOURCES = {
  adult: [
    "https://nsfw.oisd.nl/domainswild2",
  ],
  malware: [
    "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/domains/tif.mini.txt",
  ],
  gambling: [
    "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/domains/gambling.mini.txt",
  ],
};

function extractDomain(line) {
  const trimmed = line.trim().toLowerCase();
  if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("!")) {
    return null;
  }
  const cleaned = trimmed
    .replace(/^\|\|/, "")
    .replace(/\^.*$/, "")
    .replace(/^0\.0\.0\.0\s+/, "")
    .replace(/^127\.0\.0\.1\s+/, "")
    .replace(/^\*\./, "")
    .trim();
  if (!cleaned || !cleaned.includes(".") || cleaned.includes(" ")) {
    return null;
  }
  return cleaned;
}

async function buildCategory(name, urls, outDir) {
  const domains = new Set();
  for (const url of urls) {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed fetching ${url}: ${res.status}`);
    }
    const text = await res.text();
    for (const line of text.split(/\r?\n/)) {
      const domain = extractDomain(line);
      if (domain) {
        domains.add(domain);
      }
    }
  }
  const sorted = Array.from(domains).sort();
  const target = path.join(outDir, `${name}.txt`);
  await writeFile(target, `${sorted.join("\n")}\n`, "utf8");
  return { name, count: sorted.length, target };
}

async function main() {
  const outDir = path.resolve(process.cwd(), "dist");
  await mkdir(outDir, { recursive: true });
  for (const [name, urls] of Object.entries(SOURCES)) {
    const result = await buildCategory(name, urls, outDir);
    process.stdout.write(`[Shomer Lists] ${result.name}: ${result.count} domains -> ${result.target}\n`);
  }
}

main().catch((err) => {
  process.stderr.write(`[Shomer Lists] Error: ${err.message}\n`);
  process.exit(1);
});
