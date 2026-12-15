import { describe, expect, it } from "vitest";
import {
  buildNxDomainWire,
  buildSafeSearchWireOrNull,
  DNS_QTYPE_A,
  DNS_QTYPE_AAAA,
  DNS_QTYPE_HTTPS,
  matchesDomainSuffix,
  parseDnsQueryWire,
} from "@/lib/domain/doh-wire";

function makeWireQuery(domain: string, qtype = DNS_QTYPE_A): Uint8Array {
  const labels = domain.split(".");
  const qname: number[] = [];
  for (const label of labels) {
    qname.push(label.length);
    for (let i = 0; i < label.length; i++) qname.push(label.charCodeAt(i));
  }
  qname.push(0);
  const out = new Uint8Array(12 + qname.length + 4);
  out[0] = 0xab;
  out[1] = 0xcd;
  out[2] = 0x01; // RD=1
  out[5] = 0x01; // QDCOUNT=1
  out.set(qname, 12);
  const off = 12 + qname.length;
  out[off] = (qtype >>> 8) & 0xff;
  out[off + 1] = qtype & 0xff;
  out[off + 3] = 0x01; // IN
  return out;
}

describe("RFC 8484 DoH wire parser & responder (Issue #62)", () => {
  it("parses QNAME/QTYPE and synthesizes NXDOMAIN for blocked domains", () => {
    const q = makeWireQuery("vm.tiktok.com", DNS_QTYPE_AAAA);
    const parsed = parseDnsQueryWire(q);
    expect(parsed).not.toBeNull();
    expect(parsed?.qname).toBe("vm.tiktok.com");
    expect(parsed?.qtype).toBe(DNS_QTYPE_AAAA);
    expect(matchesDomainSuffix(parsed!.qname, ["tiktok.com"])).toBe(true);

    const nx = buildNxDomainWire(q, parsed!.questionEndOffset);
    expect(nx[0]).toBe(0xab);
    expect(nx[1]).toBe(0xcd);
    expect(nx[3] & 0x0f).toBe(3); // RCODE = NXDOMAIN
  });

  it("enforces SafeSearch VIP for Google A and returns NODATA for HTTPS Type 65", () => {
    const qA = makeWireQuery("www.google.com", DNS_QTYPE_A);
    const parsedA = parseDnsQueryWire(qA)!;
    const respA = buildSafeSearchWireOrNull(qA, parsedA, true);
    expect(respA).not.toBeNull();
    expect(Array.from(respA!.slice(-4))).toEqual([216, 239, 38, 120]);

    const qHttps = makeWireQuery("www.google.com", DNS_QTYPE_HTTPS);
    const parsedHttps = parseDnsQueryWire(qHttps)!;
    const respHttps = buildSafeSearchWireOrNull(qHttps, parsedHttps, true);
    expect(respHttps).not.toBeNull();
    expect(respHttps![7]).toBe(0); // ANCOUNT=0 (NODATA)
  });
});
