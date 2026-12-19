/**
 * Pure Domain Module: Compiled Open-Source Blocklist Pack & Suffix Matcher (ADR-0032 Phase 1).
 *
 * Parses raw community domain feeds (HaGeZi, OISD, StevenBlack) into normalized,
 * deduplicated domain sets with O(labels) parent-suffix matching and mandatory
 * canary safety verification so Israeli essentials are never accidentally broken.
 *
 * Enforced by ESLint (ADR-0007): zero Node fs/crypto, Next.js, or React imports.
 */

export type BlocklistCategoryId =
  | "nsfw"
  | "gambling"
  | "malware_tif"
  | "bypass_doh_vpn"
  | "ads_oisd";

export interface BlocklistPackEntry {
  category: BlocklistCategoryId;
  fileName: string;
  domainCount: number;
  gzipBytes: number;
  sha256: string;
  sourceName: string;
  sourceUrl: string;
}

export interface BlocklistManifest {
  schemaVersion: 1;
  generatedAt: string;
  totalDomains: number;
  packs: BlocklistPackEntry[];
}

export interface CanaryCheckResult {
  passed: boolean;
  missingBlocks: string[];
  falsePositives: string[];
}

const DOMAIN_REGEX =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/;

const RESERVED_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "broadcasthost",
  "ip6-localhost",
  "ip6-loopback",
  "local",
]);

/**
 * Normalizes a single line from hosts (`0.0.0.0 foo.com`), AdBlock (`||foo.com^`),
 * wildcard (`*.foo.com`), or plain domain lists into a canonical lowercase FQDN.
 * Returns null for comments, blank lines, IP literals, or reserved local names.
 */
export function normalizeBlocklistLine(rawLine: string): string | null {
  let line = rawLine.trim();
  if (!line || line.startsWith("#") || line.startsWith("!") || line.startsWith("/")) {
    return null;
  }

  // Strip inline comments
  const hashIdx = line.indexOf("#");
  if (hashIdx !== -1) {
    line = line.slice(0, hashIdx).trim();
  }
  if (!line) return null;

  // Handle hosts format: "0.0.0.0 example.com" or "127.0.0.1 example.com"
  const parts = line.split(/\s+/);
  if (parts.length >= 2 && (parts[0] === "0.0.0.0" || parts[0] === "127.0.0.1" || parts[0] === "::" || parts[0] === "::1")) {
    line = parts[1];
  } else if (parts.length > 1) {
    return null;
  }

  // Handle AdBlock / ABP domain syntax: "||example.com^" or "||example.com^$important"
  if (line.startsWith("||")) {
    line = line.slice(2);
    const caretIdx = line.indexOf("^");
    if (caretIdx !== -1) {
      line = line.slice(0, caretIdx);
    }
    // Reject rules with path/regex qualifiers
    if (line.includes("/") || line.includes("$") || line.includes("*")) {
      return null;
    }
  }

  // Handle wildcard prefix: "*.example.com"
  if (line.startsWith("*.")) {
    line = line.slice(2);
  }

  line = line.toLowerCase().replace(/\.+$/, "");
  if (!line || RESERVED_HOSTS.has(line)) return null;
  if (!DOMAIN_REGEX.test(line)) return null;

  return line;
}

/**
 * Compiles raw lines from one or more feeds into a deduplicated canonical domain Set.
 */
export function compileDomainSet(rawLines: Iterable<string>): Set<string> {
  const result = new Set<string>();
  for (const raw of rawLines) {
    const domain = normalizeBlocklistLine(raw);
    if (domain) {
      result.add(domain);
    }
  }
  return result;
}

/**
 * O(labels) exact + parent-suffix lookup:
 * matching "sub.tracker.example.com" checks:
 * 1. "sub.tracker.example.com"
 * 2. "tracker.example.com"
 * 3. "example.com"
 */
export function matchDomainInSet(
  queryDomain: string,
  domainSet: ReadonlySet<string>
): string | null {
  const normalized = queryDomain.trim().toLowerCase().replace(/\.+$/, "");
  if (!normalized) return null;

  if (domainSet.has(normalized)) {
    return normalized;
  }

  let dotIdx = normalized.indexOf(".");
  while (dotIdx !== -1) {
    const parent = normalized.slice(dotIdx + 1);
    if (parent.includes(".") && domainSet.has(parent)) {
      return parent;
    }
    dotIdx = normalized.indexOf(".", dotIdx + 1);
  }

  return null;
}

/**
 * Verifies a compiled domain set against mandatory block canaries and allow canaries
 * (e.g. must block adult canaries, must NEVER block dirshu.co.il / gov.il / google.com).
 */
export function validateBlocklistCanaries(
  domainSet: ReadonlySet<string>,
  canaries: {
    mustBlock: readonly string[];
    mustAllow: readonly string[];
  }
): CanaryCheckResult {
  const missingBlocks: string[] = [];
  const falsePositives: string[] = [];

  for (const target of canaries.mustBlock) {
    if (!matchDomainInSet(target, domainSet)) {
      missingBlocks.push(target);
    }
  }

  for (const safe of canaries.mustAllow) {
    if (matchDomainInSet(safe, domainSet)) {
      falsePositives.push(safe);
    }
  }

  return {
    passed: missingBlocks.length === 0 && falsePositives.length === 0,
    missingBlocks,
    falsePositives,
  };
}

const VALID_CATEGORIES = new Set<BlocklistCategoryId>([
  "nsfw",
  "gambling",
  "malware_tif",
  "bypass_doh_vpn",
  "ads_oisd",
]);

export function parseBlocklistManifest(raw: unknown): BlocklistManifest | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) return null;
  if (typeof obj.generatedAt !== "string" || !obj.generatedAt) return null;
  if (typeof obj.totalDomains !== "number" || obj.totalDomains < 0) return null;
  if (!Array.isArray(obj.packs)) return null;

  const packs: BlocklistPackEntry[] = [];
  for (const item of obj.packs) {
    if (!item || typeof item !== "object") return null;
    const p = item as Record<string, unknown>;
    if (
      typeof p.category !== "string" ||
      !VALID_CATEGORIES.has(p.category as BlocklistCategoryId) ||
      typeof p.fileName !== "string" ||
      typeof p.domainCount !== "number" ||
      typeof p.gzipBytes !== "number" ||
      typeof p.sha256 !== "string" ||
      !/^[a-f0-9]{64}$/i.test(p.sha256) ||
      typeof p.sourceName !== "string" ||
      typeof p.sourceUrl !== "string"
    ) {
      return null;
    }
    packs.push({
      category: p.category as BlocklistCategoryId,
      fileName: p.fileName,
      domainCount: p.domainCount,
      gzipBytes: p.gzipBytes,
      sha256: p.sha256.toLowerCase(),
      sourceName: p.sourceName,
      sourceUrl: p.sourceUrl,
    });
  }

  return {
    schemaVersion: 1,
    generatedAt: obj.generatedAt,
    totalDomains: obj.totalDomains,
    packs,
  };
}
