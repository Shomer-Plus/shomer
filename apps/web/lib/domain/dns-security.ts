/**
 * Pure Domain Module: NextDNS / AdGuardHome-Grade DNS Security & CNAME Uncloaking (ADR-0032 Phase 2).
 *
 * Implements clean-room:
 * 1. RFC 1035 DNS Response Wire Parser (with label pointer compression)
 * 2. CNAME Uncloaking — inspects every CNAME hop against blocklists
 * 3. DNS Rebinding Shield — blocks private/loopback/link-local answers for public domains
 * 4. IDN Homograph Guard — flags deceptive punycode (`xn--`) spoofing labels
 *
 * Enforced by ESLint (ADR-0007): zero Node, database, Next.js, or React imports.
 */

import type {
  DnsSecurityReason,
  DnsSecurityVerdict,
  ParsedDnsResponseRecords,
} from "@/types/dns";

export type { DnsSecurityReason, DnsSecurityVerdict, ParsedDnsResponseRecords };

const DNS_TYPE_A = 1;
const DNS_TYPE_CNAME = 5;
const DNS_TYPE_AAAA = 28;

const LOCAL_ONLY_SUFFIXES = [".local", ".lan", ".home", ".internal", ".localhost"];

function isLocalHostname(domain: string): boolean {
  const d = domain.trim().toLowerCase().replace(/\.+$/, "");
  if (!d || d === "localhost" || !d.includes(".")) return true;
  return LOCAL_ONLY_SUFFIXES.some((s) => d.endsWith(s));
}

/**
 * Checks whether an IPv4 address belongs to a private, loopback, link-local,
 * unspecified, or carrier-grade NAT range (DNS rebinding target).
 */
export function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 (unspecified / sinkhole)
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  return false;
}

/**
 * Expands a valid IPv6 string (including `::` compression and IPv4-mapped `::ffff:a.b.c.d`)
 * into 8 numeric 16-bit hextets, or returns `null` if malformed.
 */
function parseIpv6Hextets(ip: string): number[] | null {
  let norm = ip.trim().toLowerCase();
  // Strip optional zone index (e.g. fe80::1%eth0)
  const zoneIdx = norm.indexOf("%");
  if (zoneIdx !== -1) norm = norm.slice(0, zoneIdx);
  if (!norm) return null;

  // Handle dotted-quad IPv4 suffix (e.g. ::ffff:127.0.0.1)
  const lastColon = norm.lastIndexOf(":");
  if (lastColon !== -1 && norm.slice(lastColon + 1).includes(".")) {
    const v4Part = norm.slice(lastColon + 1);
    const octets = v4Part.split(".").map((n) => Number(n));
    if (
      octets.length !== 4 ||
      octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
    ) {
      return null;
    }
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    norm = `${norm.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const parts = norm.split("::");
  if (parts.length > 2) return null;

  const left = parts[0] ? parts[0].split(":") : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(":") : [];

  if (parts.length === 1 && left.length !== 8) return null;
  if (parts.length === 2 && left.length + right.length >= 8) return null;

  const missing = parts.length === 2 ? 8 - (left.length + right.length) : 0;
  const full = [...left, ...Array<string>(missing).fill("0"), ...right];
  if (full.length !== 8) return null;

  const hextets: number[] = [];
  for (const h of full) {
    if (!/^[0-9a-f]{1,4}$/.test(h)) return null;
    hextets.push(parseInt(h, 16));
  }
  return hextets;
}

/**
 * Checks whether an IPv6 address is loopback (::1), unspecified (::),
 * unique-local (fc00::/7), link-local (fe80::/10), or an IPv4-mapped
 * private/reserved address (::ffff:0:0/96).
 */
export function isPrivateOrReservedIpv6(ip: string): boolean {
  const hextets = parseIpv6Hextets(ip);
  if (!hextets) return false;

  const allZeroPrefix =
    hextets[0] === 0 &&
    hextets[1] === 0 &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0;

  // :: (unspecified) or ::1 (loopback)
  if (allZeroPrefix && hextets[5] === 0 && hextets[6] === 0 && (hextets[7] === 0 || hextets[7] === 1)) {
    return true;
  }

  // IPv4-mapped IPv6 (::ffff:a.b.c.d / 0:0:0:0:0:ffff:xxxx:yyyy)
  if (allZeroPrefix && hextets[5] === 0xffff) {
    const a = (hextets[6] >>> 8) & 0xff;
    const b = hextets[6] & 0xff;
    const c = (hextets[7] >>> 8) & 0xff;
    const d = hextets[7] & 0xff;
    return isPrivateOrReservedIpv4(`${a}.${b}.${c}.${d}`);
  }

  const firstHextet = hextets[0];
  // fc00::/7 (Unique Local)
  if ((firstHextet & 0xfe00) === 0xfc00) return true;
  // fe80::/10 (Link-Local)
  if ((firstHextet & 0xffc0) === 0xfe80) return true;
  return false;
}

// RFC 3492 Bootstring parameters for Punycode
const PUNYCODE_BASE = 36;
const PUNYCODE_TMIN = 1;
const PUNYCODE_TMAX = 26;
const PUNYCODE_SKEW = 38;
const PUNYCODE_DAMP = 700;
const PUNYCODE_INITIAL_BIAS = 72;
const PUNYCODE_INITIAL_N = 0x80;
const PUNYCODE_MAX_INT = 2147483647;

function decodePunycodeDigit(codePoint: number): number {
  if (codePoint >= 0x30 && codePoint <= 0x39) return codePoint - 0x30 + 26; // '0'-'9' -> 26..35
  if (codePoint >= 0x41 && codePoint <= 0x5a) return codePoint - 0x41; // 'A'-'Z' -> 0..25
  if (codePoint >= 0x61 && codePoint <= 0x7a) return codePoint - 0x61; // 'a'-'z' -> 0..25
  return -1;
}

function adaptPunycodeBias(delta: number, numPoints: number, firstTime: boolean): number {
  let d = firstTime ? Math.floor(delta / PUNYCODE_DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  const threshold = ((PUNYCODE_BASE - PUNYCODE_TMIN) * PUNYCODE_TMAX) >> 1;
  while (d > threshold) {
    d = Math.floor(d / (PUNYCODE_BASE - PUNYCODE_TMIN));
    k += PUNYCODE_BASE;
  }
  return Math.floor(k + ((PUNYCODE_BASE - PUNYCODE_TMIN + 1) * d) / (d + PUNYCODE_SKEW));
}

/**
 * Pure, zero-dependency RFC 3492 Punycode decoder for a single DNS label.
 * Accepts either a raw `xn--...` ACE label or a plain ASCII label.
 * Returns `null` if an `xn--` label is malformed or overflows RFC 3492 bounds.
 */
export function decodePunycodeLabel(label: string): string | null {
  const lower = label.trim().toLowerCase();
  if (!lower.startsWith("xn--")) {
    return lower;
  }
  const input = lower.slice(4);
  if (!input) return null;

  const output: number[] = [];
  const lastDelim = input.lastIndexOf("-");
  let inputIdx = 0;

  if (lastDelim > 0) {
    for (let j = 0; j < lastDelim; j++) {
      const cp = input.charCodeAt(j);
      if (cp >= 0x80) return null;
      output.push(cp);
    }
    inputIdx = lastDelim + 1;
  } else if (lastDelim === 0) {
    inputIdx = 1;
  }

  let n = PUNYCODE_INITIAL_N;
  let i = 0;
  let bias = PUNYCODE_INITIAL_BIAS;

  while (inputIdx < input.length) {
    const oldi = i;
    let w = 1;

    for (let k = PUNYCODE_BASE; ; k += PUNYCODE_BASE) {
      if (inputIdx >= input.length) return null;
      const digit = decodePunycodeDigit(input.charCodeAt(inputIdx++));
      if (digit < 0 || digit >= PUNYCODE_BASE) return null;
      if (digit > Math.floor((PUNYCODE_MAX_INT - i) / w)) return null;
      i += digit * w;

      const t =
        k <= bias
          ? PUNYCODE_TMIN
          : k >= bias + PUNYCODE_TMAX
            ? PUNYCODE_TMAX
            : k - bias;
      if (digit < t) break;

      const baseMinusT = PUNYCODE_BASE - t;
      if (w > Math.floor(PUNYCODE_MAX_INT / baseMinusT)) return null;
      w *= baseMinusT;
    }

    const outLen = output.length + 1;
    bias = adaptPunycodeBias(i - oldi, outLen, oldi === 0);
    const nIncrement = Math.floor(i / outLen);
    if (nIncrement > PUNYCODE_MAX_INT - n) return null;
    n += nIncrement;
    i %= outLen;

    if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return null;
    output.splice(i, 0, n);
    i++;
  }

  try {
    return String.fromCodePoint(...output);
  } catch {
    return null;
  }
}

/**
 * Decodes all `xn--` punycode labels in a domain into Unicode.
 * Returns `null` if any `xn--` label fails RFC 3492 decoding.
 */
export function decodeIdnDomain(domain: string): string | null {
  const clean = domain.trim().toLowerCase().replace(/\.+$/, "");
  if (!clean) return "";
  const decodedLabels: string[] = [];
  for (const label of clean.split(".")) {
    const decoded = decodePunycodeLabel(label);
    if (decoded === null) return null;
    decodedLabels.push(decoded);
  }
  return decodedLabels.join(".");
}

type ScriptBucket = "latin" | "cyrillic" | "greek" | "hebrew" | "arabic" | "cjk" | "other";

function classifyCodePointScript(cp: number): ScriptBucket | null {
  // Ignore digits, hyphens, underscores (common across scripts)
  if ((cp >= 0x30 && cp <= 0x39) || cp === 0x2d || cp === 0x5f) {
    return null;
  }
  if (
    (cp >= 0x41 && cp <= 0x5a) ||
    (cp >= 0x61 && cp <= 0x7a) ||
    (cp >= 0xc0 && cp <= 0x024f)
  ) {
    return "latin";
  }
  if ((cp >= 0x0400 && cp <= 0x04ff) || (cp >= 0x0500 && cp <= 0x052f)) {
    return "cyrillic";
  }
  if ((cp >= 0x0370 && cp <= 0x03ff) || (cp >= 0x1f00 && cp <= 0x1fff)) {
    return "greek";
  }
  if (cp >= 0x0590 && cp <= 0x05ff) {
    return "hebrew";
  }
  if (
    (cp >= 0x0600 && cp <= 0x06ff) ||
    (cp >= 0x0750 && cp <= 0x077f) ||
    (cp >= 0x08a0 && cp <= 0x08ff)
  ) {
    return "arabic";
  }
  if (
    (cp >= 0x4e00 && cp <= 0x9fff) || // CJK Unified Ideographs
    (cp >= 0x3400 && cp <= 0x4dbf) || // CJK Extension A
    (cp >= 0x3040 && cp <= 0x309f) || // Hiragana
    (cp >= 0x30a0 && cp <= 0x30ff) || // Katakana
    (cp >= 0xac00 && cp <= 0xd7af) // Hangul Syllables
  ) {
    return "cjk";
  }
  return "other";
}

// Cyrillic & Greek characters that visually spoof ASCII Latin letters (UTS #39 confusables)
const CONFUSABLE_TO_LATIN: Record<string, string> = {
  // Cyrillic lookalikes
  "\u0430": "a", // а
  "\u0435": "e", // е
  "\u043e": "o", // о
  "\u0440": "p", // р
  "\u0441": "c", // с
  "\u0443": "y", // у
  "\u0445": "x", // х
  "\u0455": "s", // ѕ
  "\u0456": "i", // і
  "\u0458": "j", // ј
  "\u04bb": "h", // һ
  "\u04cf": "l", // ӏ (palochka — used in xn--80ak6aa92e.com -> аррӏе.com)
  "\u04c0": "l", // Ӏ
  "\u0501": "d", // ԁ
  "\u051b": "q", // ԛ
  "\u051d": "w", // ԝ
  "\u043a": "k", // к
  "\u043c": "m", // м
  "\u0442": "t", // т
  "\u0475": "v", // ѵ
  "\u0432": "b", // в
  "\u043d": "h", // н
  "\u0433": "r", // г
  // Greek lookalikes
  "\u03b1": "a", // α
  "\u03b2": "b", // β
  "\u03b5": "e", // ε
  "\u03b9": "i", // ι
  "\u03ba": "k", // κ
  "\u03bd": "v", // ν
  "\u03bf": "o", // ο
  "\u03c1": "p", // ρ
  "\u03c4": "t", // τ
  "\u03c5": "u", // υ
  "\u03c7": "x", // χ
  "\u03c9": "w", // ω
};

const HIGH_VALUE_BRAND_KEYWORDS = [
  "paypal",
  "google",
  "apple",
  "microsoft",
  "amazon",
  "facebook",
  "instagram",
  "netflix",
  "icloud",
  "bank",
  "leumi",
  "hapoalim",
  "discount",
  "mizrahi",
  "whatsapp",
  "telegram",
  "login",
  "verify",
  "secure",
];

function skeletonizeToLatin(label: string): { skeleton: string; allConfusable: boolean } {
  let skeleton = "";
  let letterCount = 0;
  let confusableCount = 0;

  for (const ch of label) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if ((cp >= 0x30 && cp <= 0x39) || cp === 0x2d || cp === 0x5f) {
      skeleton += ch;
      continue;
    }
    letterCount++;
    if (cp >= 0x61 && cp <= 0x7a) {
      skeleton += ch;
      confusableCount++;
    } else if (Object.prototype.hasOwnProperty.call(CONFUSABLE_TO_LATIN, ch)) {
      skeleton += CONFUSABLE_TO_LATIN[ch];
      confusableCount++;
    } else {
      skeleton += ch;
    }
  }

  return {
    skeleton,
    allConfusable: letterCount > 0 && confusableCount === letterCount,
  };
}

/**
 * Flags punycode (`xn--`) and Unicode domains that attempt IDN homograph spoofing:
 * 1. Malformed `xn--` punycode labels
 * 2. Mixed-script labels combining Latin with Cyrillic or Greek (or Cyrillic+Greek)
 * 3. Pure Cyrillic/Greek labels whose characters are 100% Latin-confusable (e.g. `xn--80ak6aa92e.com` -> `аррӏе.com`)
 *    or whose confusable skeleton matches a high-value brand
 * 4. Punycode domains paired with high-value ASCII brand/trust keywords (e.g. `xn--pple-43d.google-login.com`)
 *
 * Explicitly ALLOWS legitimate single-script Hebrew (`U+0590..U+05FF`), Arabic,
 * and CJK IDNs (e.g. `xn--4dbrk0ce.co.il` -> `ישראל.co.il`).
 */
export function isSuspiciousIdnHomograph(domain: string): boolean {
  const clean = domain.trim().toLowerCase().replace(/\.+$/, "");
  const labels = clean.split(".");
  if (labels.length < 2) return false;

  const hasPunycode = labels.some((l) => l.startsWith("xn--"));
  const hasNonAscii = /[^\x00-\x7f]/.test(clean);
  if (!hasPunycode && !hasNonAscii) return false;

  const decodedLabels: string[] = [];

  for (const rawLabel of labels) {
    const isAce = rawLabel.startsWith("xn--");
    const decoded = isAce ? decodePunycodeLabel(rawLabel) : rawLabel;
    if (decoded === null) {
      // Malformed punycode label is suspicious
      return true;
    }
    decodedLabels.push(decoded);

    const hasNonAsciiInLabel = /[^\x00-\x7f]/.test(decoded);
    if (!hasNonAsciiInLabel) continue;

    const scripts = new Set<ScriptBucket>();
    for (const ch of decoded) {
      const cp = ch.codePointAt(0);
      if (cp === undefined) continue;
      const bucket = classifyCodePointScript(cp);
      if (bucket) scripts.add(bucket);
    }

    // Legitimate single-script Hebrew, Arabic, or CJK labels are allowed
    if (
      scripts.size === 1 &&
      (scripts.has("hebrew") || scripts.has("arabic") || scripts.has("cjk"))
    ) {
      continue;
    }

    // Mixed Latin + Cyrillic/Greek or Cyrillic + Greek within a single label is a homograph attack
    if (
      (scripts.has("latin") && (scripts.has("cyrillic") || scripts.has("greek"))) ||
      (scripts.has("cyrillic") && scripts.has("greek"))
    ) {
      return true;
    }

    // Pure Cyrillic or Greek label: check for visual Latin confusable spoofing (e.g., аррӏе.com)
    if (scripts.has("cyrillic") || scripts.has("greek")) {
      const { skeleton, allConfusable } = skeletonizeToLatin(decoded);
      if (allConfusable) {
        return true;
      }
      if (HIGH_VALUE_BRAND_KEYWORDS.some((kw) => skeleton.includes(kw))) {
        return true;
      }
    }
  }

  // High-risk spoofing pattern: punycode label paired with popular ASCII trust keywords
  if (hasPunycode) {
    const joined = labels.join(".");
    if (HIGH_VALUE_BRAND_KEYWORDS.some((kw) => joined.includes(kw))) {
      return true;
    }
  }

  return false;
}

function readDnsName(
  buf: Uint8Array,
  startOffset: number
): { name: string; nextOffset: number } | null {
  const labels: string[] = [];
  let pos = startOffset;
  let jumped = false;
  let nextOffset = startOffset;
  let guard = 0;

  while (pos < buf.length && guard < 128) {
    guard++;
    const len = buf[pos];
    if (len === 0) {
      if (!jumped) nextOffset = pos + 1;
      return { name: labels.join(".").toLowerCase(), nextOffset };
    }
    if ((len & 0xc0) === 0xc0) {
      if (pos + 1 >= buf.length) return null;
      const ptr = ((len & 0x3f) << 8) | buf[pos + 1];
      if (ptr >= buf.length) return null;
      if (!jumped) {
        nextOffset = pos + 2;
        jumped = true;
      }
      pos = ptr;
      continue;
    }
    if (pos + 1 + len > buf.length) return null;
    let label = "";
    for (let i = 0; i < len; i++) {
      label += String.fromCharCode(buf[pos + 1 + i]);
    }
    labels.push(label);
    pos += 1 + len;
  }
  return null;
}

/**
 * Extracts CNAME targets, A (IPv4), and AAAA (IPv6) records from a raw RFC 1035 DNS response.
 */
export function extractDnsResponseRecords(buf: Uint8Array): ParsedDnsResponseRecords {
  const empty: ParsedDnsResponseRecords = { cnames: [], ipv4s: [], ipv6s: [] };
  if (buf.length < 12) return empty;
  // Must be a DNS response (QR bit == 1)
  if ((buf[2] & 0x80) === 0) return empty;

  const qdCount = (buf[4] << 8) | buf[5];
  const anCount = (buf[6] << 8) | buf[7];
  if (anCount === 0) return empty;

  let offset = 12;
  // Skip question section
  for (let i = 0; i < qdCount; i++) {
    const q = readDnsName(buf, offset);
    if (!q || q.nextOffset + 4 > buf.length) return empty;
    offset = q.nextOffset + 4;
  }

  const cnames: string[] = [];
  const ipv4s: string[] = [];
  const ipv6s: string[] = [];

  for (let i = 0; i < anCount && offset < buf.length; i++) {
    const rrName = readDnsName(buf, offset);
    if (!rrName || rrName.nextOffset + 10 > buf.length) break;
    const hdr = rrName.nextOffset;
    const rtype = (buf[hdr] << 8) | buf[hdr + 1];
    const rdLength = (buf[hdr + 8] << 8) | buf[hdr + 9];
    const rdataStart = hdr + 10;
    const rdataEnd = rdataStart + rdLength;
    if (rdataEnd > buf.length) break;

    if (rtype === DNS_TYPE_CNAME) {
      const target = readDnsName(buf, rdataStart);
      if (target && target.name) {
        cnames.push(target.name);
      }
    } else if (rtype === DNS_TYPE_A && rdLength === 4) {
      ipv4s.push(
        `${buf[rdataStart]}.${buf[rdataStart + 1]}.${buf[rdataStart + 2]}.${buf[rdataStart + 3]}`
      );
    } else if (rtype === DNS_TYPE_AAAA && rdLength === 16) {
      const hextets: string[] = [];
      for (let h = 0; h < 16; h += 2) {
        hextets.push(((buf[rdataStart + h] << 8) | buf[rdataStart + h + 1]).toString(16));
      }
      ipv6s.push(hextets.join(":"));
    }

    offset = rdataEnd;
  }

  return { cnames, ipv4s, ipv6s };
}

/**
 * Evaluates a resolved DNS response for CNAME cloaking and DNS rebinding attacks.
 * Note: `0.0.0.0` sinkhole answers returned by upstream Family DNS are NOT treated as
 * rebinding attacks (upstream already blocked the domain cleanly).
 */
export function evaluateDnsSecurityResponse(params: {
  queryDomain: string;
  records: ParsedDnsResponseRecords;
  isDomainBlocked: (domain: string) => boolean;
}): DnsSecurityVerdict {
  // 1. CNAME Uncloaking: check every CNAME target in the chain
  for (const cname of params.records.cnames) {
    if (params.isDomainBlocked(cname)) {
      return {
        blocked: true,
        reason: "cname_cloaking",
        matchedValue: cname,
      };
    }
  }

  // 2. DNS Rebinding Protection (only for public external domains)
  if (!isLocalHostname(params.queryDomain)) {
    for (const ip of params.records.ipv4s) {
      if (ip !== "0.0.0.0" && isPrivateOrReservedIpv4(ip)) {
        return {
          blocked: true,
          reason: "dns_rebinding",
          matchedValue: ip,
        };
      }
    }
    for (const ip6 of params.records.ipv6s) {
      if (ip6 !== "0:0:0:0:0:0:0:0" && ip6 !== "::" && isPrivateOrReservedIpv6(ip6)) {
        return {
          blocked: true,
          reason: "dns_rebinding",
          matchedValue: ip6,
        };
      }
    }
  }

  return { blocked: false, reason: "ok" };
}
