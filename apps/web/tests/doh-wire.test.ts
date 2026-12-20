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

  it("supports separate YouTube Restricted Mode (strict, moderate, off) with backward compatibility", () => {
    const qYtA = makeWireQuery("www.youtube.com", DNS_QTYPE_A);
    const parsedYtA = parseDnsQueryWire(qYtA)!;
    const qYtAAAA = makeWireQuery("m.youtube.com", DNS_QTYPE_AAAA);
    const parsedYtAAAA = parseDnsQueryWire(qYtAAAA)!;
    const qYtHttps = makeWireQuery("www.youtube.com", DNS_QTYPE_HTTPS);
    const parsedYtHttps = parseDnsQueryWire(qYtHttps)!;

    // Default when enforceSafeSearch=true -> strict (216.239.38.120 / ::78)
    const defaultStrictA = buildSafeSearchWireOrNull(qYtA, parsedYtA, true);
    expect(defaultStrictA).not.toBeNull();
    expect(Array.from(defaultStrictA!.slice(-4))).toEqual([216, 239, 38, 120]);

    // Explicit strict even when Google SafeSearch is off
    const explicitStrictA = buildSafeSearchWireOrNull(qYtA, parsedYtA, false, {
      youtubeRestrictedMode: "strict",
    });
    expect(explicitStrictA).not.toBeNull();
    expect(Array.from(explicitStrictA!.slice(-4))).toEqual([216, 239, 38, 120]);
    const explicitStrictAAAA = buildSafeSearchWireOrNull(qYtAAAA, parsedYtAAAA, false, {
      youtubeRestrictedMode: "strict",
    });
    expect(explicitStrictAAAA).not.toBeNull();
    expect(explicitStrictAAAA![explicitStrictAAAA!.length - 1]).toBe(0x78);

    // Moderate mode -> 216.239.38.119 (restrictmoderate.youtube.com) & ::77 IPv6
    const moderateA = buildSafeSearchWireOrNull(qYtA, parsedYtA, true, {
      youtubeRestrictedMode: "moderate",
    });
    expect(moderateA).not.toBeNull();
    expect(Array.from(moderateA!.slice(-4))).toEqual([216, 239, 38, 119]);

    const moderateAAAA = buildSafeSearchWireOrNull(qYtAAAA, parsedYtAAAA, true, {
      youtubeRestrictedMode: "moderate",
    });
    expect(moderateAAAA).not.toBeNull();
    expect(moderateAAAA![moderateAAAA!.length - 1]).toBe(0x77);

    const moderateHttps = buildSafeSearchWireOrNull(qYtHttps, parsedYtHttps, true, {
      youtubeRestrictedMode: "moderate",
    });
    expect(moderateHttps).not.toBeNull();
    expect(moderateHttps![7]).toBe(0); // NODATA for HTTPS RR

    // Off mode -> does not rewrite YouTube even if Google SafeSearch is on
    const offYt = buildSafeSearchWireOrNull(qYtA, parsedYtA, true, {
      youtubeRestrictedMode: "off",
    });
    expect(offYt).toBeNull();

    // Google SafeSearch still works when YouTube is off
    const qGoogleA = makeWireQuery("www.google.com", DNS_QTYPE_A);
    const parsedGoogleA = parseDnsQueryWire(qGoogleA)!;
    const googleResp = buildSafeSearchWireOrNull(qGoogleA, parsedGoogleA, true, {
      youtubeRestrictedMode: "off",
    });
    expect(googleResp).not.toBeNull();
    expect(Array.from(googleResp!.slice(-4))).toEqual([216, 239, 38, 120]);
  });
});
