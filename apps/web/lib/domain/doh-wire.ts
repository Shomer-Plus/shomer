/**
 * Pure Domain Module: RFC 8484 DNS-over-HTTPS (DoH) Wire-Format Parser & Responder (Issue #62).
 *
 * Enables dynamic per-device Shomer+ filtering on iOS, iPadOS, and macOS via Apple's
 * native `com.apple.dnsSettings.managed` payload (NextDNS / Control D architecture) at $0.
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export const DNS_QTYPE_A = 1;
export const DNS_QTYPE_AAAA = 28;
export const DNS_QTYPE_SVCB = 64;
export const DNS_QTYPE_HTTPS = 65;

export type YouTubeRestrictedMode = "off" | "moderate" | "strict";

const GOOGLE_SAFESEARCH_IPV4 = new Uint8Array([216, 239, 38, 120]);
const GOOGLE_SAFESEARCH_IPV6 = new Uint8Array([
  0x20, 0x01, 0x48, 0x60, 0x48, 0x02, 0x00, 0x32,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x78,
]);
// restrict.youtube.com (strict) & restrictmoderate.youtube.com (moderate)
const YOUTUBE_STRICT_IPV4 = new Uint8Array([216, 239, 38, 120]);
const YOUTUBE_STRICT_IPV6 = new Uint8Array([
  0x20, 0x01, 0x48, 0x60, 0x48, 0x02, 0x00, 0x32,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x78,
]);
const YOUTUBE_MODERATE_IPV4 = new Uint8Array([216, 239, 38, 119]);
const YOUTUBE_MODERATE_IPV6 = new Uint8Array([
  0x20, 0x01, 0x48, 0x60, 0x48, 0x02, 0x00, 0x32,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x77,
]);
const BING_SAFESEARCH_IPV4 = new Uint8Array([204, 79, 197, 220]);

const GOOGLE_SAFESEARCH_HOSTS = new Set([
  "google.com",
  "www.google.com",
  "m.google.com",
  "search.google.com",
  "google.co.il",
  "www.google.co.il",
  "m.google.co.il",
  "google.co.uk",
  "www.google.co.uk",
]);

const YOUTUBE_RESTRICTED_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtubei.googleapis.com",
  "youtube.googleapis.com",
  "www.youtube-nocookie.com",
]);

const BING_SAFESEARCH_HOSTS = new Set(["bing.com", "www.bing.com", "m.bing.com"]);

export interface ParsedDnsWireQuery {
  qname: string;
  qtype: number;
  questionEndOffset: number;
}

export function parseDnsQueryWire(buf: Uint8Array): ParsedDnsWireQuery | null {
  if (buf.length < 13) return null;
  // Reject responses (QR bit == 1)
  if ((buf[2] & 0x80) !== 0) return null;
  const qdCount = (buf[4] << 8) | buf[5];
  if (qdCount !== 1) return null;

  const labels: string[] = [];
  let pos = 12;
  let guard = 0;

  while (pos < buf.length && guard < 128) {
    guard++;
    const len = buf[pos];
    if (len === 0) {
      pos += 1;
      // Require full 4-byte QTYPE + QCLASS after root label (reject truncated packets)
      if (pos + 4 > buf.length) return null;
      const qtype = (buf[pos] << 8) | buf[pos + 1];
      return {
        qname: labels.join(".").toLowerCase(),
        qtype,
        questionEndOffset: pos + 4,
      };
    }
    if ((len & 0xc0) !== 0) return null;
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

export function matchesDomainSuffix(domain: string, list: readonly string[]): boolean {
  const clean = domain.trim().replace(/\.+$/, "").toLowerCase();
  if (!clean || list.length === 0) return false;
  for (const candidate of list) {
    const c = candidate.trim().replace(/\.+$/, "").toLowerCase();
    if (!c) continue;
    if (clean === c || clean.endsWith(`.${c}`)) return true;
  }
  return false;
}

export function buildNxDomainWire(query: Uint8Array, questionEndOffset: number): Uint8Array {
  const end = Math.max(12, Math.min(questionEndOffset, query.length));
  const out = new Uint8Array(end);
  out.set(query.subarray(0, end), 0);
  const rd = query[2] & 0x01;
  out[2] = 0x80 | rd; // QR=1, RD preserved
  out[3] = 0x83; // RA=1, RCODE=3 (NXDOMAIN)
  out[4] = 0;
  out[5] = end > 12 ? 1 : 0;
  out.fill(0, 6, 12);
  return out;
}

export function buildNoDataWire(query: Uint8Array, questionEndOffset: number): Uint8Array {
  const end = Math.max(12, Math.min(questionEndOffset, query.length));
  const out = new Uint8Array(end);
  out.set(query.subarray(0, end), 0);
  const rd = query[2] & 0x01;
  out[2] = 0x80 | rd;
  out[3] = 0x80; // RA=1, RCODE=0 (NOERROR, ANCOUNT=0)
  out[4] = 0;
  out[5] = end > 12 ? 1 : 0;
  out.fill(0, 6, 12);
  return out;
}

function buildSyntheticIpWire(
  query: Uint8Array,
  questionEndOffset: number,
  rrType: number,
  ipBytes: Uint8Array,
  ttlSeconds = 30
): Uint8Array {
  const qEnd = Math.min(questionEndOffset, query.length);
  const out = new Uint8Array(qEnd + 12 + ipBytes.length);
  out.set(query.subarray(0, qEnd), 0);
  const rd = query[2] & 0x01;
  out[2] = 0x80 | rd;
  out[3] = 0x80; // RA=1, NOERROR
  out[4] = 0;
  out[5] = 1; // QDCOUNT=1
  out[6] = 0;
  out[7] = 1; // ANCOUNT=1
  out.fill(0, 8, 12);

  let p = qEnd;
  out[p++] = 0xc0;
  out[p++] = 0x0c; // Name pointer to offset 12
  out[p++] = (rrType >>> 8) & 0xff;
  out[p++] = rrType & 0xff;
  out[p++] = 0;
  out[p++] = 1; // CLASS IN
  out[p++] = (ttlSeconds >>> 24) & 0xff;
  out[p++] = (ttlSeconds >>> 16) & 0xff;
  out[p++] = (ttlSeconds >>> 8) & 0xff;
  out[p++] = ttlSeconds & 0xff;
  out[p++] = (ipBytes.length >>> 8) & 0xff;
  out[p++] = ipBytes.length & 0xff;
  out.set(ipBytes, p);
  return out;
}

export interface SafeSearchWireOptions {
  youtubeRestrictedMode?: YouTubeRestrictedMode;
}

export function buildSafeSearchWireOrNull(
  query: Uint8Array,
  parsed: ParsedDnsWireQuery,
  enforceSafeSearch: boolean,
  options?: SafeSearchWireOptions
): Uint8Array | null {
  const host = parsed.qname.toLowerCase();

  // Separate YouTube Restricted Mode (defaults to "strict" when enforceSafeSearch is true)
  if (YOUTUBE_RESTRICTED_HOSTS.has(host)) {
    const ytMode: YouTubeRestrictedMode =
      options?.youtubeRestrictedMode ?? (enforceSafeSearch ? "strict" : "off");
    if (ytMode === "off") return null;

    if (parsed.qtype === DNS_QTYPE_HTTPS || parsed.qtype === DNS_QTYPE_SVCB) {
      return buildNoDataWire(query, parsed.questionEndOffset);
    }
    if (parsed.qtype === DNS_QTYPE_A) {
      return buildSyntheticIpWire(
        query,
        parsed.questionEndOffset,
        DNS_QTYPE_A,
        ytMode === "moderate" ? YOUTUBE_MODERATE_IPV4 : YOUTUBE_STRICT_IPV4
      );
    }
    if (parsed.qtype === DNS_QTYPE_AAAA) {
      return buildSyntheticIpWire(
        query,
        parsed.questionEndOffset,
        DNS_QTYPE_AAAA,
        ytMode === "moderate" ? YOUTUBE_MODERATE_IPV6 : YOUTUBE_STRICT_IPV6
      );
    }
    return null;
  }

  if (!enforceSafeSearch) return null;
  const isGoogle = GOOGLE_SAFESEARCH_HOSTS.has(host);
  const isBing = BING_SAFESEARCH_HOSTS.has(host);
  if (!isGoogle && !isBing) return null;

  if (parsed.qtype === DNS_QTYPE_HTTPS || parsed.qtype === DNS_QTYPE_SVCB) {
    return buildNoDataWire(query, parsed.questionEndOffset);
  }
  if (parsed.qtype === DNS_QTYPE_A) {
    return buildSyntheticIpWire(
      query,
      parsed.questionEndOffset,
      DNS_QTYPE_A,
      isBing ? BING_SAFESEARCH_IPV4 : GOOGLE_SAFESEARCH_IPV4
    );
  }
  if (parsed.qtype === DNS_QTYPE_AAAA) {
    return isGoogle
      ? buildSyntheticIpWire(
          query,
          parsed.questionEndOffset,
          DNS_QTYPE_AAAA,
          GOOGLE_SAFESEARCH_IPV6
        )
      : buildNoDataWire(query, parsed.questionEndOffset);
  }
  return null;
}
