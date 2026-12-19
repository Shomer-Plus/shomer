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

const DNS_TYPE_A = 1;
const DNS_TYPE_CNAME = 5;
const DNS_TYPE_AAAA = 28;

export interface ParsedDnsResponseRecords {
  cnames: string[];
  ipv4s: string[];
  ipv6s: string[];
}

export interface DnsSecurityVerdict {
  blocked: boolean;
  reason: "ok" | "idn_homograph" | "cname_cloaking" | "dns_rebinding";
  matchedValue?: string;
}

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
 * Checks whether an IPv6 address is loopback (::1), unspecified (::),
 * unique-local (fc00::/7), or link-local (fe80::/10).
 */
export function isPrivateOrReservedIpv6(ip: string): boolean {
  const norm = ip.trim().toLowerCase();
  if (norm === "::" || norm === "::1" || norm === "0:0:0:0:0:0:0:0" || norm === "0:0:0:0:0:0:0:1") {
    return true;
  }
  const firstHextet = parseInt(norm.split(":")[0] || "0", 16);
  if (Number.isNaN(firstHextet)) return false;
  // fc00::/7 (Unique Local)
  if ((firstHextet & 0xfe00) === 0xfc00) return true;
  // fe80::/10 (Link-Local)
  if ((firstHextet & 0xffc0) === 0xfe80) return true;
  return false;
}

/**
 * Flags punycode (`xn--`) domains that attempt homograph spoofing of high-value
 * brands or contain suspicious mixed-label punycode patterns.
 * Legitimate Hebrew/Arabic IDNs on standard `.co.il` / `.org.il` are NOT blindly blocked
 * unless they combine suspicious ASCII brand lookalikes with punycode.
 */
export function isSuspiciousIdnHomograph(domain: string): boolean {
  const labels = domain.trim().toLowerCase().replace(/\.+$/, "").split(".");
  if (labels.length < 2) return false;
  const hasPunycode = labels.some((l) => l.startsWith("xn--"));
  if (!hasPunycode) return false;

  // High-risk spoofing pattern: punycode label paired with popular ASCII trust keywords
  const suspiciousKeywords = [
    "paypal",
    "google",
    "apple",
    "microsoft",
    "bank",
    "leumi",
    "hapoalim",
    "whatsapp",
    "login",
    "verify",
    "secure",
  ];
  const joined = labels.join(".");
  return suspiciousKeywords.some((kw) => joined.includes(kw));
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
