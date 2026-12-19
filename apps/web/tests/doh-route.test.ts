import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/doh/[token]/route";
import { DNS_QTYPE_A } from "@/lib/domain/doh-wire";

function encodeLabels(domain: string): number[] {
  const bytes: number[] = [];
  for (const label of domain.split(".")) {
    bytes.push(label.length);
    for (let i = 0; i < label.length; i += 1) {
      bytes.push(label.charCodeAt(i));
    }
  }
  bytes.push(0);
  return bytes;
}

function makeWireQuery(domain: string, qtype = DNS_QTYPE_A): Uint8Array {
  const qname = encodeLabels(domain);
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

function buildSyntheticDnsResponse(params: {
  qname: string;
  cnameTarget?: string;
  ipv4?: [number, number, number, number];
}): Uint8Array {
  const qLabels = encodeLabels(params.qname);
  const anCount = (params.cnameTarget ? 1 : 0) + (params.ipv4 ? 1 : 0);
  const header = [
    0xab, 0xcd, // TXID matching makeWireQuery
    0x81, 0x80, // QR=1, RD=1, RA=1, RCODE=0
    0x00, 0x01, // QDCOUNT=1
    0x00, anCount,
    0x00, 0x00,
    0x00, 0x00,
  ];
  const question = [...qLabels, 0x00, 0x01, 0x00, 0x01];
  const answers: number[] = [];

  if (params.cnameTarget) {
    const rdata = encodeLabels(params.cnameTarget);
    answers.push(
      0xc0, 0x0c,
      0x00, 0x05, // TYPE=CNAME
      0x00, 0x01, // CLASS=IN
      0x00, 0x00, 0x00, 0x3c,
      (rdata.length >> 8) & 0xff,
      rdata.length & 0xff,
      ...rdata
    );
  }

  if (params.ipv4) {
    answers.push(
      0xc0, 0x0c,
      0x00, 0x01, // TYPE=A
      0x00, 0x01, // CLASS=IN
      0x00, 0x00, 0x00, 0x3c,
      0x00, 0x04,
      ...params.ipv4
    );
  }

  return new Uint8Array([...header, ...question, ...answers]);
}

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function stubUpstreamFetch(
  responder: (url: string, init?: RequestInit) => Response | Promise<Response>
) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    // Ignore background HaGeZi jsDelivr warmup fetches in unit tests
    if (url.includes("cdn.jsdelivr.net")) {
      return new Response("", { status: 200 });
    }
    return responder(url, init);
  });
}

describe("DoH RFC 8484 Route Integration (/api/doh/[token])", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns RFC 8484 health metadata on GET without ?dns parameter", async () => {
    const req = new Request("https://shomer.example/api/doh/unknown-token-health");
    const res = await GET(req, { params: Promise.resolve({ token: "unknown-token-health" }) });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; service: string; protocol: string };
    expect(body.ok).toBe(true);
    expect(body.service).toBe("shomer-doh");
    expect(body.protocol).toContain("RFC 8484");
  });

  it("falls back to family policy for unknown tokens, blocks adult/IDN domains, and emits X-Shomer-Zero-Log: true", async () => {
    const fetchSpy = stubUpstreamFetch(() => {
      throw new Error("Upstream should not be called for locally blocked queries");
    });

    const adultQuery = makeWireQuery("pornhub.com");
    const adultRes = await POST(
      new Request("https://shomer.example/api/doh/unknown-tok-1", {
        method: "POST",
        headers: { "Content-Type": "application/dns-message" },
        body: Buffer.from(adultQuery),
      }),
      { params: Promise.resolve({ token: "unknown-tok-1" }) }
    );

    expect(adultRes.status).toBe(200);
    expect(adultRes.headers.get("Content-Type")).toBe("application/dns-message");
    expect(adultRes.headers.get("X-Shomer-Zero-Log")).toBe("true");
    const adultWire = new Uint8Array(await adultRes.arrayBuffer());
    expect(adultWire[3] & 0x0f).toBe(3); // RCODE = NXDOMAIN

    const idnQuery = makeWireQuery("xn--pple-43d.google-login.com");
    const idnRes = await POST(
      new Request("https://shomer.example/api/doh/unknown-tok-1", {
        method: "POST",
        headers: { "Content-Type": "application/dns-message" },
        body: Buffer.from(idnQuery),
      }),
      { params: Promise.resolve({ token: "unknown-tok-1" }) }
    );
    expect(idnRes.status).toBe(200);
    expect(idnRes.headers.get("X-Shomer-Zero-Log")).toBe("true");
    const idnWire = new Uint8Array(await idnRes.arrayBuffer());
    expect(idnWire[3] & 0x0f).toBe(3);

    const upstreamCalls = fetchSpy.mock.calls.filter(
      ([u]) => !String(u).includes("cdn.jsdelivr.net")
    );
    expect(upstreamCalls).toHaveLength(0);
  });

  it("synthesizes Google SafeSearch VIP (216.239.38.120) with X-Shomer-Zero-Log header", async () => {
    const fetchSpy = stubUpstreamFetch(() => {
      throw new Error("Upstream should not be called when SafeSearch VIP is synthesized");
    });

    const query = makeWireQuery("www.google.com", DNS_QTYPE_A);
    const res = await POST(
      new Request("https://shomer.example/api/doh/unknown-tok-safesearch", {
        method: "POST",
        headers: { "Content-Type": "application/dns-message" },
        body: Buffer.from(query),
      }),
      { params: Promise.resolve({ token: "unknown-tok-safesearch" }) }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("X-Shomer-Zero-Log")).toBe("true");
    const wire = new Uint8Array(await res.arrayBuffer());
    expect(wire[3] & 0x0f).toBe(0); // NOERROR
    expect(Array.from(wire.slice(-4))).toEqual([216, 239, 38, 120]);

    const upstreamCalls = fetchSpy.mock.calls.filter(
      ([u]) => !String(u).includes("cdn.jsdelivr.net")
    );
    expect(upstreamCalls).toHaveLength(0);
  });

  it("short-circuits upstream CNAME cloaking and DNS rebinding responses into NXDOMAIN", async () => {
    // 1. CNAME cloaking: innocent domain CNAMEs into blocked adult domain
    stubUpstreamFetch(() => {
      const cloaked = buildSyntheticDnsResponse({
        qname: "cdn.innocent-site.co.il",
        cnameTarget: "media.pornhub.com",
        ipv4: [104, 21, 10, 2],
      });
      return new Response(Buffer.from(cloaked), {
        status: 200,
        headers: { "Content-Type": "application/dns-message" },
      });
    });

    const cnameRes = await POST(
      new Request("https://shomer.example/api/doh/unknown-tok-sec", {
        method: "POST",
        headers: { "Content-Type": "application/dns-message" },
        body: Buffer.from(makeWireQuery("cdn.innocent-site.co.il")),
      }),
      { params: Promise.resolve({ token: "unknown-tok-sec" }) }
    );
    expect(cnameRes.status).toBe(200);
    expect(cnameRes.headers.get("X-Shomer-Zero-Log")).toBe("true");
    const cnameWire = new Uint8Array(await cnameRes.arrayBuffer());
    expect(cnameWire[3] & 0x0f).toBe(3); // Blocked -> NXDOMAIN

    vi.restoreAllMocks();

    // 2. DNS rebinding: public domain resolves to RFC1918 192.168.1.1
    stubUpstreamFetch(() => {
      const rebind = buildSyntheticDnsResponse({
        qname: "rebind-attack.example",
        ipv4: [192, 168, 1, 1],
      });
      return new Response(Buffer.from(rebind), {
        status: 200,
        headers: { "Content-Type": "application/dns-message" },
      });
    });

    const rebindRes = await POST(
      new Request("https://shomer.example/api/doh/unknown-tok-sec", {
        method: "POST",
        headers: { "Content-Type": "application/dns-message" },
        body: Buffer.from(makeWireQuery("rebind-attack.example")),
      }),
      { params: Promise.resolve({ token: "unknown-tok-sec" }) }
    );
    expect(rebindRes.status).toBe(200);
    expect(rebindRes.headers.get("X-Shomer-Zero-Log")).toBe("true");
    const rebindWire = new Uint8Array(await rebindRes.arrayBuffer());
    expect(rebindWire[3] & 0x0f).toBe(3); // Blocked -> NXDOMAIN
  });

  it("passes clean public DNS answers through over RFC 8484 GET ?dns= with X-Shomer-Zero-Log", async () => {
    const cleanAnswer = buildSyntheticDnsResponse({
      qname: "dirshu.co.il",
      ipv4: [104, 21, 55, 10],
    });
    stubUpstreamFetch(
      () =>
        new Response(Buffer.from(cleanAnswer), {
          status: 200,
          headers: { "Content-Type": "application/dns-message" },
        })
    );

    const dnsParam = toBase64Url(makeWireQuery("dirshu.co.il"));
    const res = await GET(
      new Request(`https://shomer.example/api/doh/unknown-tok-clean?dns=${dnsParam}`),
      { params: Promise.resolve({ token: "unknown-tok-clean" }) }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/dns-message");
    expect(res.headers.get("X-Shomer-Zero-Log")).toBe("true");
    const wire = new Uint8Array(await res.arrayBuffer());
    expect(wire[3] & 0x0f).toBe(0); // NOERROR
    expect(Array.from(wire.slice(-4))).toEqual([104, 21, 55, 10]);
  });

  it("rejects malformed or too-short DNS payloads with HTTP 400", async () => {
    const res = await POST(
      new Request("https://shomer.example/api/doh/unknown-tok-bad", {
        method: "POST",
        headers: { "Content-Type": "application/dns-message" },
        body: new Uint8Array([1, 2, 3]),
      }),
      { params: Promise.resolve({ token: "unknown-tok-bad" }) }
    );
    expect(res.status).toBe(400);
  });
});
