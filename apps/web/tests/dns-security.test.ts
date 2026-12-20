import { describe, expect, it } from "vitest";
import {
  decodeIdnDomain,
  decodePunycodeLabel,
  evaluateDnsSecurityResponse,
  extractDnsResponseRecords,
  isPrivateOrReservedIpv4,
  isPrivateOrReservedIpv6,
  isSuspiciousIdnHomograph,
} from "../lib/domain/dns-security";

function encodeLabels(domain: string): number[] {
  const bytes: number[] = [];
  for (const label of domain.split(".")) {
    bytes.push(label.length);
    for (let i = 0; i < label.length; i++) {
      bytes.push(label.charCodeAt(i));
    }
  }
  bytes.push(0);
  return bytes;
}

function buildSyntheticDnsResponse(params: {
  qname: string;
  cnameTarget?: string;
  ipv4?: [number, number, number, number];
}): Uint8Array {
  const qLabels = encodeLabels(params.qname);
  const anCount = (params.cnameTarget ? 1 : 0) + (params.ipv4 ? 1 : 0);
  const header = [
    0x12, 0x34, // TXID
    0x81, 0x80, // QR=1 Response, RD=1, RA=1
    0x00, 0x01, // QDCOUNT=1
    0x00, anCount, // ANCOUNT
    0x00, 0x00, // NSCOUNT
    0x00, 0x00, // ARCOUNT
  ];
  const question = [...qLabels, 0x00, 0x01, 0x00, 0x01]; // QTYPE=A, QCLASS=IN
  const answers: number[] = [];

  if (params.cnameTarget) {
    const rdata = encodeLabels(params.cnameTarget);
    answers.push(
      0xc0, 0x0c, // Name pointer to question
      0x00, 0x05, // TYPE=CNAME
      0x00, 0x01, // CLASS=IN
      0x00, 0x00, 0x00, 0x3c, // TTL=60
      (rdata.length >> 8) & 0xff,
      rdata.length & 0xff,
      ...rdata
    );
  }

  if (params.ipv4) {
    answers.push(
      0xc0, 0x0c, // Name pointer
      0x00, 0x01, // TYPE=A
      0x00, 0x01, // CLASS=IN
      0x00, 0x00, 0x00, 0x3c, // TTL=60
      0x00, 0x04, // RDLENGTH=4
      ...params.ipv4
    );
  }

  return new Uint8Array([...header, ...question, ...answers]);
}

describe("DNS Security: CNAME Uncloaking & DNS Rebinding (ADR-0032 Phase 2)", () => {
  it("extracts CNAME targets and IPv4 addresses from compressed DNS response packets", () => {
    const wire = buildSyntheticDnsResponse({
      qname: "metrics.news.co.il",
      cnameTarget: "tracker.cloaked-ads.net",
      ipv4: [93, 184, 216, 34],
    });
    const parsed = extractDnsResponseRecords(wire);
    expect(parsed.cnames).toEqual(["tracker.cloaked-ads.net"]);
    expect(parsed.ipv4s).toEqual(["93.184.216.34"]);
  });

  it("blocks disguised CNAME cloaking when underlying target hits blocklist", () => {
    const wire = buildSyntheticDnsResponse({
      qname: "cdn.innocent-site.co.il",
      cnameTarget: "media.blocked-adult.example",
      ipv4: [104, 21, 10, 2],
    });
    const records = extractDnsResponseRecords(wire);
    const verdict = evaluateDnsSecurityResponse({
      queryDomain: "cdn.innocent-site.co.il",
      records,
      isDomainBlocked: (d) => d.endsWith("blocked-adult.example"),
    });
    expect(verdict).toEqual({
      blocked: true,
      reason: "cname_cloaking",
      matchedValue: "media.blocked-adult.example",
    });
  });

  it("blocks DNS rebinding when a public domain resolves to RFC1918 or loopback IP", () => {
    const wire = buildSyntheticDnsResponse({
      qname: "rebind-attack.example",
      ipv4: [192, 168, 1, 1],
    });
    const records = extractDnsResponseRecords(wire);
    const verdict = evaluateDnsSecurityResponse({
      queryDomain: "rebind-attack.example",
      records,
      isDomainBlocked: () => false,
    });
    expect(verdict).toEqual({
      blocked: true,
      reason: "dns_rebinding",
      matchedValue: "192.168.1.1",
    });
  });

  it("allows clean Israeli essentials like dirshu.co.il with public IPs", () => {
    const wire = buildSyntheticDnsResponse({
      qname: "dirshu.co.il",
      ipv4: [104, 21, 55, 10],
    });
    const records = extractDnsResponseRecords(wire);
    const verdict = evaluateDnsSecurityResponse({
      queryDomain: "dirshu.co.il",
      records,
      isDomainBlocked: () => false,
    });
    expect(verdict).toEqual({ blocked: false, reason: "ok" });
  });

  it("identifies private/reserved IPv4 & IPv6 ranges accurately", () => {
    expect(isPrivateOrReservedIpv4("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIpv4("172.16.0.1")).toBe(true);
    expect(isPrivateOrReservedIpv4("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIpv4("1.1.1.3")).toBe(false);
    expect(isPrivateOrReservedIpv6("::1")).toBe(true);
    expect(isPrivateOrReservedIpv6("fe80::1")).toBe(true);
    expect(isPrivateOrReservedIpv6("2606:4700:4700::1113")).toBe(false);
  });

  it("decodes RFC 3492 punycode labels accurately and rejects malformed ACE labels", () => {
    // Classic Cyrillic Apple homograph (аррӏе)
    expect(decodePunycodeLabel("xn--80ak6aa92e")).toBe("\u0430\u0440\u0440\u04cf\u0435");
    expect(decodeIdnDomain("xn--80ak6aa92e.com")).toBe("\u0430\u0440\u0440\u04cf\u0435.com");

    // Legitimate Hebrew (ישראל), Arabic (امارات), and CJK (中国 / 日本)
    expect(decodePunycodeLabel("xn--4dbrk0ce")).toBe("ישראל");
    expect(decodeIdnDomain("xn--4dbrk0ce.co.il")).toBe("ישראל.co.il");
    expect(decodePunycodeLabel("xn--mgbaam7a8h")).toBe("امارات");
    expect(decodePunycodeLabel("xn--fiqs8s")).toBe("中国");
    expect(decodePunycodeLabel("xn--wgv71a")).toBe("日本");

    // Plain ASCII passthrough & malformed ACE rejection
    expect(decodePunycodeLabel("dirshu")).toBe("dirshu");
    expect(decodePunycodeLabel("xn--")).toBeNull();
    expect(decodePunycodeLabel("xn--!!!")).toBeNull();
    expect(decodeIdnDomain("xn--!!!.com")).toBeNull();
  });

  it("blocks Cyrillic/Greek IDN homograph spoofing while allowing legitimate Hebrew, Arabic, and CJK IDNs", () => {
    // Pure Cyrillic confusable spoof: xn--80ak6aa92e.com -> аррӏе.com
    expect(isSuspiciousIdnHomograph("xn--80ak6aa92e.com")).toBe(true);
    // Mixed Latin + Cyrillic: pаypal.com (xn--pypal-4ve.com)
    expect(isSuspiciousIdnHomograph("xn--pypal-4ve.com")).toBe(true);
    // Mixed Latin + Greek confusable
    expect(isSuspiciousIdnHomograph("g\u03bf\u03bfgle.com")).toBe(true);
    // Pure Greek all-confusable label
    expect(isSuspiciousIdnHomograph("\u03b1\u03c1\u03c1\u03b9\u03b5.com")).toBe(true);
    // Punycode paired with high-value ASCII brand keyword
    expect(isSuspiciousIdnHomograph("xn--pple-43d.google-login.com")).toBe(true);
    // Malformed punycode label
    expect(isSuspiciousIdnHomograph("xn--!!!.com")).toBe(true);

    // Legitimate single-script Hebrew, Arabic, and CJK IDNs MUST be allowed
    expect(isSuspiciousIdnHomograph("xn--4dbrk0ce.co.il")).toBe(false); // ישראל.co.il
    expect(isSuspiciousIdnHomograph("ישראל.co.il")).toBe(false);
    expect(isSuspiciousIdnHomograph("xn--mgbaam7a8h.com")).toBe(false); // امارات.com
    expect(isSuspiciousIdnHomograph("xn--fiqs8s.com")).toBe(false); // 中国.com
    expect(isSuspiciousIdnHomograph("xn--wgv71a.jp")).toBe(false); // 日本.jp

    // Normal ASCII domains
    expect(isSuspiciousIdnHomograph("dirshu.co.il")).toBe(false);
    expect(isSuspiciousIdnHomograph("google.co.il")).toBe(false);
  });
});
