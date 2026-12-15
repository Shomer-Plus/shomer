import { describe, expect, it } from "vitest";
import {
  buildNoDataWire,
  buildNxDomainWire,
  buildSafeSearchWireOrNull,
  DNS_QTYPE_A,
  DNS_QTYPE_AAAA,
  DNS_QTYPE_HTTPS,
  DNS_QTYPE_SVCB,
  matchesDomainSuffix,
  parseDnsQueryWire,
} from "../lib/domain/doh-wire";

function buildWireQuery(
  domain: string,
  qtype: number = DNS_QTYPE_A,
  opts?: { txId?: number; flagsHigh?: number; qdCount?: number; extraBytes?: number[] }
): Uint8Array {
  const labels = domain ? domain.split(".") : [];
  const qname: number[] = [];
  for (const label of labels) {
    qname.push(label.length);
    for (let i = 0; i < label.length; i++) qname.push(label.charCodeAt(i));
  }
  qname.push(0);

  const txId = opts?.txId ?? 0x4242;
  const flagsHigh = opts?.flagsHigh ?? 0x01;
  const qdCount = opts?.qdCount ?? 1;
  const extra = opts?.extraBytes ?? [];

  const buf = new Uint8Array(12 + qname.length + 4 + extra.length);
  buf[0] = (txId >>> 8) & 0xff;
  buf[1] = txId & 0xff;
  buf[2] = flagsHigh;
  buf[3] = 0x00;
  buf[4] = (qdCount >>> 8) & 0xff;
  buf[5] = qdCount & 0xff;
  buf.set(qname, 12);
  const off = 12 + qname.length;
  buf[off] = (qtype >>> 8) & 0xff;
  buf[off + 1] = qtype & 0xff;
  buf[off + 2] = 0x00;
  buf[off + 3] = 0x01;
  if (extra.length > 0) buf.set(extra, off + 4);
  return buf;
}

describe("RFC 8484 DoH Wire Parser & Responder Fuzz Matrix (ADR-0018)", () => {
  it.each([0, 1, 2, 4, 8, 11, 12, 13, 14, 15, 16])(
    "safely rejects short/empty buffer of length %i without throwing",
    (len) => {
      const buf = new Uint8Array(len);
      if (len >= 6) buf[5] = 1; // QDCOUNT=1
      expect(parseDnsQueryWire(buf)).toBeNull();
    }
  );

  it("rejects DNS responses where QR bit (0x80) is set", () => {
    const q = buildWireQuery("example.com", DNS_QTYPE_A, { flagsHigh: 0x81 });
    expect(parseDnsQueryWire(q)).toBeNull();
  });

  it("rejects queries with QDCOUNT=0", () => {
    const q = buildWireQuery("example.com", DNS_QTYPE_A, { qdCount: 0 });
    expect(parseDnsQueryWire(q)).toBeNull();
  });

  it.each([0xc0, 0xc1, 0xff, 0x80, 0x40])(
    "rejects compression pointer or reserved label length byte 0x%s",
    (badLen) => {
      const buf = new Uint8Array(20);
      buf[2] = 0x01;
      buf[5] = 0x01;
      buf[12] = badLen;
      buf[13] = 0x0c;
      expect(parseDnsQueryWire(buf)).toBeNull();
    }
  );

  it.each([0, 1, 2, 3])(
    "rejects truncated queries with only %i bytes after root label (requires 4-byte QTYPE+QCLASS)",
    (trailingBytes) => {
      const full = buildWireQuery("a.b", DNS_QTYPE_A);
      const cut = full.subarray(0, full.length - (4 - trailingBytes));
      expect(parseDnsQueryWire(cut)).toBeNull();
    }
  );

  it("rejects label length overflowing buffer boundary", () => {
    const buf = new Uint8Array(20);
    buf[2] = 0x01;
    buf[5] = 0x01;
    buf[12] = 30; // claims 30 bytes when only 7 remain
    expect(parseDnsQueryWire(buf)).toBeNull();
  });

  it("enforces 128-label loop guard against pathological label chains", () => {
    const buf = new Uint8Array(12 + 135 * 2 + 5);
    buf[2] = 0x01;
    buf[5] = 0x01;
    for (let i = 0; i < 135; i++) {
      buf[12 + i * 2] = 1;
      buf[12 + i * 2 + 1] = 0x61; // 'a'
    }
    buf[12 + 135 * 2] = 0;
    expect(parseDnsQueryWire(buf)).toBeNull();
  });

  it("never throws across 200 deterministic pseudo-random fuzzed packets", () => {
    let seed = 0x1337c0de;
    const nextByte = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed >>> 24) & 0xff;
    };
    for (let i = 0; i < 200; i++) {
      const len = i % 64;
      const buf = new Uint8Array(len);
      for (let j = 0; j < len; j++) buf[j] = nextByte();
      expect(() => parseDnsQueryWire(buf)).not.toThrow();
    }
  });

  it("normalizes mixed-case and punycode domain names cleanly", () => {
    const q1 = buildWireQuery("WWw.TikTok.COM", DNS_QTYPE_AAAA);
    const p1 = parseDnsQueryWire(q1);
    expect(p1?.qname).toBe("www.tiktok.com");
    expect(p1?.qtype).toBe(DNS_QTYPE_AAAA);

    const q2 = buildWireQuery("xn--4dbklr2c8d.co.il", DNS_QTYPE_A);
    const p2 = parseDnsQueryWire(q2);
    expect(p2?.qname).toBe("xn--4dbklr2c8d.co.il");
  });

  it("buildNxDomainWire preserves TX ID & RD bit, sets RCODE=3, and trims EDNS0 OPT", () => {
    const q = buildWireQuery("tiktok.com", DNS_QTYPE_A, {
      txId: 0xbeef,
      flagsHigh: 0x01,
      extraBytes: [0x00, 0x00, 0x29, 0x04, 0xd0, 0x00, 0x00, 0x80, 0x00, 0x00, 0x00],
    });
    const parsed = parseDnsQueryWire(q)!;
    const nx = buildNxDomainWire(q, parsed.questionEndOffset);
    expect(nx.length).toBe(parsed.questionEndOffset);
    expect(nx[0]).toBe(0xbe);
    expect(nx[1]).toBe(0xef);
    expect(nx[2]).toBe(0x81); // QR=1, RD=1
    expect(nx[3]).toBe(0x83); // RA=1, RCODE=3
    expect(nx[7]).toBe(0); // ANCOUNT=0
    expect(nx[11]).toBe(0); // ARCOUNT=0
  });

  it("buildNoDataWire preserves RD=0 when query had RD=0 and sets RCODE=0, ANCOUNT=0", () => {
    const q = buildWireQuery("www.google.com", DNS_QTYPE_HTTPS, { flagsHigh: 0x00 });
    const parsed = parseDnsQueryWire(q)!;
    const nd = buildNoDataWire(q, parsed.questionEndOffset);
    expect(nd[2]).toBe(0x80); // QR=1, RD=0
    expect(nd[3]).toBe(0x80); // RA=1, RCODE=0
    expect(nd[7]).toBe(0);
  });

  it.each([
    "google.com",
    "www.google.com",
    "google.co.il",
    "www.google.co.il",
    "google.co.uk",
    "www.google.co.uk",
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtubei.googleapis.com",
    "youtube.googleapis.com",
    "www.youtube-nocookie.com",
  ])("SafeSearch rewrites %s A->216.239.38.120, AAAA->SafeSearch IPv6, HTTPS/SVCB->NODATA", (host) => {
    const qA = buildWireQuery(host, DNS_QTYPE_A);
    const respA = buildSafeSearchWireOrNull(qA, parseDnsQueryWire(qA)!, true)!;
    expect(Array.from(respA.slice(-4))).toEqual([216, 239, 38, 120]);

    const qAAAA = buildWireQuery(host, DNS_QTYPE_AAAA);
    const respAAAA = buildSafeSearchWireOrNull(qAAAA, parseDnsQueryWire(qAAAA)!, true)!;
    expect(respAAAA[7]).toBe(1);
    expect(respAAAA[respAAAA.length - 1]).toBe(0x78);

    const qHttps = buildWireQuery(host, DNS_QTYPE_HTTPS);
    const respHttps = buildSafeSearchWireOrNull(qHttps, parseDnsQueryWire(qHttps)!, true)!;
    expect(respHttps[7]).toBe(0);

    const qSvcb = buildWireQuery(host, DNS_QTYPE_SVCB);
    const respSvcb = buildSafeSearchWireOrNull(qSvcb, parseDnsQueryWire(qSvcb)!, true)!;
    expect(respSvcb[7]).toBe(0);

    // Non-A/AAAA/HTTPS/SVCB (e.g. TXT=16) returns null so normal lookup proceeds
    const qTxt = buildWireQuery(host, 16);
    expect(buildSafeSearchWireOrNull(qTxt, parseDnsQueryWire(qTxt)!, true)).toBeNull();

    // When SafeSearch disabled, returns null
    expect(buildSafeSearchWireOrNull(qA, parseDnsQueryWire(qA)!, false)).toBeNull();
  });

  it.each(["bing.com", "www.bing.com", "m.bing.com"])(
    "SafeSearch rewrites Bing host %s A->204.79.197.220 and AAAA/HTTPS->NODATA",
    (host) => {
      const qA = buildWireQuery(host, DNS_QTYPE_A);
      const respA = buildSafeSearchWireOrNull(qA, parseDnsQueryWire(qA)!, true)!;
      expect(Array.from(respA.slice(-4))).toEqual([204, 79, 197, 220]);

      const qAAAA = buildWireQuery(host, DNS_QTYPE_AAAA);
      const respAAAA = buildSafeSearchWireOrNull(qAAAA, parseDnsQueryWire(qAAAA)!, true)!;
      expect(respAAAA[7]).toBe(0);
    }
  );

  it("matchesDomainSuffix prevents partial-label false positives and handles trailing dots", () => {
    expect(matchesDomainSuffix("x.com", ["x.com"])).toBe(true);
    expect(matchesDomainSuffix("api.x.com.", ["x.com"])).toBe(true);
    expect(matchesDomainSuffix("box.com", ["x.com"])).toBe(false);
    expect(matchesDomainSuffix("netflix.com", ["x.com"])).toBe(false);
    expect(matchesDomainSuffix("", ["x.com"])).toBe(false);
    expect(matchesDomainSuffix("tiktok.com", [])).toBe(false);
  });
});
