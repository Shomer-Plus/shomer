import { describe, expect, it } from "vitest";
import {
  evaluateDnsSecurityResponse,
  extractDnsResponseRecords,
  isPrivateOrReservedIpv4,
  isPrivateOrReservedIpv6,
  isSuspiciousIdnHomograph,
} from "../lib/domain/dns-security";
import {
  buildSafeSearchWireOrNull,
  DNS_QTYPE_A,
  DNS_QTYPE_AAAA,
  DNS_QTYPE_HTTPS,
  DNS_QTYPE_SVCB,
  parseDnsQueryWire,
  type YouTubeRestrictedMode,
} from "../lib/domain/doh-wire";
import {
  deriveEffectiveDnsFilter,
  evaluateDomainAgainstFilter,
} from "../lib/domain/effective-blocklist";
import { isScheduleActiveAt, type ScheduleRule } from "../lib/domain/schedules";

/**
 * Deterministic Mulberry32 PRNG so every stress simulation run is 100% reproducible in CI.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

function buildDnsQueryWire(domain: string, qtype: number, txid = 0x4242, rd = true): Uint8Array {
  const qname = encodeLabels(domain);
  const out = new Uint8Array(12 + qname.length + 4);
  out[0] = (txid >>> 8) & 0xff;
  out[1] = txid & 0xff;
  out[2] = rd ? 0x01 : 0x00;
  out[5] = 0x01; // QDCOUNT=1
  out.set(qname, 12);
  const off = 12 + qname.length;
  out[off] = (qtype >>> 8) & 0xff;
  out[off + 1] = qtype & 0xff;
  out[off + 3] = 0x01; // CLASS IN
  return out;
}

function buildSyntheticDnsResponseWire(params: {
  qname: string;
  cnames?: string[];
  ipv4s?: [number, number, number, number][];
  ipv6s?: Uint8Array[];
}): Uint8Array {
  const qLabels = encodeLabels(params.qname);
  const cnames = params.cnames ?? [];
  const ipv4s = params.ipv4s ?? [];
  const ipv6s = params.ipv6s ?? [];
  const anCount = cnames.length + ipv4s.length + ipv6s.length;

  const header = [
    0xab, 0xcd, // TXID
    0x81, 0x80, // QR=1, RD=1, RA=1, NOERROR
    0x00, 0x01, // QDCOUNT=1
    (anCount >>> 8) & 0xff,
    anCount & 0xff,
    0x00, 0x00,
    0x00, 0x00,
  ];
  const qtype = ipv6s.length > 0 && ipv4s.length === 0 ? DNS_QTYPE_AAAA : DNS_QTYPE_A;
  const question = [...qLabels, (qtype >>> 8) & 0xff, qtype & 0xff, 0x00, 0x01];
  const answers: number[] = [];

  for (const cname of cnames) {
    const rdata = encodeLabels(cname);
    answers.push(
      0xc0, 0x0c,
      0x00, 0x05, // TYPE=CNAME
      0x00, 0x01, // CLASS=IN
      0x00, 0x00, 0x00, 0x3c,
      (rdata.length >>> 8) & 0xff,
      rdata.length & 0xff,
      ...rdata
    );
  }

  for (const ip of ipv4s) {
    answers.push(
      0xc0, 0x0c,
      0x00, 0x01, // TYPE=A
      0x00, 0x01,
      0x00, 0x00, 0x00, 0x3c,
      0x00, 0x04,
      ...ip
    );
  }

  for (const ip6 of ipv6s) {
    answers.push(
      0xc0, 0x0c,
      0x00, 0x1c, // TYPE=AAAA
      0x00, 0x01,
      0x00, 0x00, 0x00, 0x3c,
      0x00, 0x10,
      ...Array.from(ip6)
    );
  }

  return new Uint8Array([...header, ...question, ...answers]);
}

function ipv6BytesFromHextets(hextets: [number, number, number, number, number, number, number, number]): Uint8Array {
  const out = new Uint8Array(16);
  for (let i = 0; i < 8; i += 1) {
    out[i * 2] = (hextets[i] >>> 8) & 0xff;
    out[i * 2 + 1] = hextets[i] & 0xff;
  }
  return out;
}

/**
 * 2026-06-07 is a Sunday (dayOfWeek = 0).
 */
function makeWeekDate(dayOfWeek: number, hour: number, minute = 0): Date {
  return new Date(2026, 5, 7 + dayOfWeek, hour, minute, 0, 0);
}

describe("Overnight Web DoH & Policy Red-Team Stress Simulation (1,000+ evaluations)", () => {
  const TIERS = ["basic", "family", "strict", "kosher"] as const;

  const CRITICAL_KOSHER_ISRAELI_DOMAINS = [
    "dirshu.co.il",
    "gov.il",
    "clalit.co.il",
    "maccabi4u.co.il",
    "mda.org.il",
    "bankhapoalim.co.il",
    "leumi.co.il",
    "whatsapp.net",
    "waze.com",
    "google.co.il",
    "shomer-plus.onrender.com",
  ] as const;

  describe("1. Critical Kosher & Israeli Allowlist Zero-False-Positive Proof", () => {
    it("NEVER blocks any critical Kosher/Israeli domain or subdomain across basic, family, strict, and kosher tiers", () => {
      const subdomainPrefixes = ["", "www.", "my.", "login."];
      let evaluations = 0;

      for (const tier of TIERS) {
        const filter = deriveEffectiveDnsFilter({
          level: tier,
          blockGoogleImages: true,
          enforceSafeSearch: true,
        });

        for (const baseDomain of CRITICAL_KOSHER_ISRAELI_DOMAINS) {
          for (const prefix of subdomainPrefixes) {
            const candidate = `${prefix}${baseDomain}`;
            const decision = evaluateDomainAgainstFilter(candidate, filter);
            evaluations += 1;
            expect(
              decision.blocked,
              `FALSE POSITIVE: ${candidate} was blocked on tier=${tier} (reason=${decision.reason})`
            ).toBe(false);

            // Also verify IDN homograph guard and clean public IP response never false-positive
            expect(isSuspiciousIdnHomograph(candidate), `IDN false positive on ${candidate}`).toBe(false);
          }

          const cleanWire = buildSyntheticDnsResponseWire({
            qname: baseDomain,
            ipv4s: [[104, 21, 55, 10]],
          });
          const records = extractDnsResponseRecords(cleanWire);
          const secVerdict = evaluateDnsSecurityResponse({
            queryDomain: baseDomain,
            records,
            isDomainBlocked: (d) => evaluateDomainAgainstFilter(d, filter).blocked,
          });
          expect(secVerdict, `Security false positive on ${baseDomain} (${tier})`).toEqual({
            blocked: false,
            reason: "ok",
          });
        }
      }

      // 4 tiers * 11 domains * 4 variants = 176 filter evaluations
      expect(evaluations).toBe(176);
    });
  });

  describe("2. Adversarial Threat Matrix (Adult, Gambling, Social, Bypass/DoH, CNAME, Rebinding, IDN)", () => {
    it("blocks 100% of adult, gambling, social, and bypass VPN/DoH domains on their target tiers", () => {
      const filters = {
        basic: deriveEffectiveDnsFilter({ level: "basic", enforceSafeSearch: true }),
        family: deriveEffectiveDnsFilter({ level: "family", enforceSafeSearch: true }),
        strict: deriveEffectiveDnsFilter({ level: "strict", enforceSafeSearch: true }),
        kosher: deriveEffectiveDnsFilter({ level: "kosher", enforceSafeSearch: true }),
      };

      const adultDomains = [
        "pornhub.com",
        "www.pornhub.com",
        "xvideos.com",
        "xnxx.com",
        "xhamster.com",
        "onlyfans.com",
        "chaturbate.com",
        "redtube.com",
        "youporn.com",
        "porn.com",
        "cdn.pornhub.com",
        "m.xvideos.com",
      ];
      const gamblingDomains = [
        "bet365.com",
        "www.bet365.com",
        "888casino.com",
        "pokerstars.com",
        "stake.com",
        "winner.co.il",
        "draftkings.com",
      ];
      const socialDomains = [
        "tiktok.com",
        "vm.tiktok.com",
        "tiktokcdn.com",
        "instagram.com",
        "www.instagram.com",
        "cdninstagram.com",
        "facebook.com",
        "snapchat.com",
        "twitter.com",
        "x.com",
        "reddit.com",
        "telegram.org",
        "discord.com",
      ];
      const dohBypassDomains = [
        "dns.google",
        "dns.google.com",
        "one.one.one.one",
        "doh.opendns.com",
        "cloudflare-dns.com",
        "mozilla.cloudflare-dns.com",
        "chrome.cloudflare-dns.com",
        "mask.icloud.com",
        "use-application-dns.net",
        "dns.quad9.net",
        "dns.nextdns.io",
        "dns.mullvad.net",
      ];
      const vpnBypassDomains = [
        "nordvpn.com",
        "expressvpn.com",
        "protonvpn.com",
        "surfshark.com",
        "torproject.org",
        "croxyproxy.com",
        "proxysite.com",
        "psiphon3.com",
      ];

      let checks = 0;

      // Adult & DoH bypass MUST be 100% blocked on ALL 4 tiers
      for (const tier of TIERS) {
        for (const d of [...adultDomains, ...dohBypassDomains]) {
          checks += 1;
          expect(evaluateDomainAgainstFilter(d, filters[tier]).blocked, `${d} on ${tier}`).toBe(true);
        }
      }

      // Gambling MUST be 100% blocked on family, strict, kosher
      for (const tier of ["family", "strict", "kosher"] as const) {
        for (const d of gamblingDomains) {
          checks += 1;
          expect(evaluateDomainAgainstFilter(d, filters[tier]).blocked, `${d} on ${tier}`).toBe(true);
        }
      }

      // Social & VPN bypass MUST be 100% blocked on strict and kosher
      for (const tier of ["strict", "kosher"] as const) {
        for (const d of [...socialDomains, ...vpnBypassDomains]) {
          checks += 1;
          expect(evaluateDomainAgainstFilter(d, filters[tier]).blocked, `${d} on ${tier}`).toBe(true);
        }
      }

      expect(checks).toBeGreaterThanOrEqual(150);
    });

    it("detects and blocks multi-hop CNAME cloaking chains across adult, gambling, social, and tracker targets", () => {
      const strictFilter = deriveEffectiveDnsFilter({ level: "strict" });
      const cloakingScenarios: Array<{ qname: string; cnames: string[]; expectedMatch: string }> = [
        {
          qname: "metrics.innocent-blog.co.il",
          cnames: ["edge.cdn-wrapper.net", "pixel.doubleclick.net"],
          expectedMatch: "pixel.doubleclick.net",
        },
        {
          qname: "video.disguised-portal.org",
          cnames: ["hop1.fastly-edge.net", "hop2.media-relay.io", "cdn.pornhub.com"],
          expectedMatch: "cdn.pornhub.com",
        },
        {
          qname: "promo.sports-digest.co.il",
          cnames: ["aff.bet365.com"],
          expectedMatch: "aff.bet365.com",
        },
        {
          qname: "reels.social-mirror.net",
          cnames: ["proxy.cdn-hub.net", "api.tiktok.com"],
          expectedMatch: "api.tiktok.com",
        },
        {
          qname: "feed.photo-clone.org",
          cnames: ["static.cdninstagram.com"],
          expectedMatch: "static.cdninstagram.com",
        },
        {
          qname: "doh-tunnel.stealth.net",
          cnames: ["resolver.dns.google"],
          expectedMatch: "resolver.dns.google",
        },
      ];

      for (const scenario of cloakingScenarios) {
        const wire = buildSyntheticDnsResponseWire({
          qname: scenario.qname,
          cnames: scenario.cnames,
          ipv4s: [[104, 21, 10, 2]],
        });
        const records = extractDnsResponseRecords(wire);
        expect(records.cnames).toEqual(scenario.cnames);

        const verdict = evaluateDnsSecurityResponse({
          queryDomain: scenario.qname,
          records,
          isDomainBlocked: (candidate) => evaluateDomainAgainstFilter(candidate, strictFilter).blocked,
        });
        expect(verdict).toEqual({
          blocked: true,
          reason: "cname_cloaking",
          matchedValue: scenario.expectedMatch,
        });
      }
    });

    it("blocks 100% of IPv4, IPv6, and IPv4-mapped IPv6 DNS rebinding attacks while allowing public & sinkhole IPs", () => {
      const ipv4RebindTargets: Array<[number, number, number, number]> = [
        [127, 0, 0, 1],
        [127, 0, 1, 1],
        [10, 0, 0, 1],
        [10, 255, 255, 1],
        [172, 16, 0, 1],
        [172, 31, 255, 254],
        [192, 168, 1, 1],
        [192, 168, 0, 254],
        [169, 254, 169, 254],
        [100, 64, 0, 1],
        [100, 127, 255, 254],
      ];

      for (const octets of ipv4RebindTargets) {
        const ipStr = octets.join(".");
        expect(isPrivateOrReservedIpv4(ipStr), `IPv4 ${ipStr}`).toBe(true);

        const wire = buildSyntheticDnsResponseWire({
          qname: "rebind-v4.attacker.example",
          ipv4s: [octets],
        });
        const records = extractDnsResponseRecords(wire);
        const verdict = evaluateDnsSecurityResponse({
          queryDomain: "rebind-v4.attacker.example",
          records,
          isDomainBlocked: () => false,
        });
        expect(verdict, `Wire rebinding for ${ipStr}`).toEqual({
          blocked: true,
          reason: "dns_rebinding",
          matchedValue: ipStr,
        });
      }

      const ipv6RebindCases: Array<{ label: string; text: string; bytes: Uint8Array }> = [
        {
          label: "::1",
          text: "::1",
          bytes: ipv6BytesFromHextets([0, 0, 0, 0, 0, 0, 0, 1]),
        },
        {
          label: "fc00::1",
          text: "fc00::1",
          bytes: ipv6BytesFromHextets([0xfc00, 0, 0, 0, 0, 0, 0, 1]),
        },
        {
          label: "fd12:3456::1",
          text: "fd12:3456::1",
          bytes: ipv6BytesFromHextets([0xfd12, 0x3456, 0, 0, 0, 0, 0, 1]),
        },
        {
          label: "fe80::1",
          text: "fe80::1",
          bytes: ipv6BytesFromHextets([0xfe80, 0, 0, 0, 0, 0, 0, 1]),
        },
        {
          label: "::ffff:127.0.0.1 (IPv4-mapped loopback)",
          text: "::ffff:127.0.0.1",
          bytes: ipv6BytesFromHextets([0, 0, 0, 0, 0, 0xffff, 0x7f00, 0x0001]),
        },
        {
          label: "::ffff:192.168.1.1 (IPv4-mapped RFC1918)",
          text: "::ffff:192.168.1.1",
          bytes: ipv6BytesFromHextets([0, 0, 0, 0, 0, 0xffff, 0xc0a8, 0x0101]),
        },
        {
          label: "::ffff:169.254.169.254 (IPv4-mapped cloud metadata)",
          text: "::ffff:169.254.169.254",
          bytes: ipv6BytesFromHextets([0, 0, 0, 0, 0, 0xffff, 0xa9fe, 0xa9fe]),
        },
      ];

      for (const tc of ipv6RebindCases) {
        expect(isPrivateOrReservedIpv6(tc.text), `IPv6 text ${tc.label}`).toBe(true);

        const wire = buildSyntheticDnsResponseWire({
          qname: "rebind-v6.attacker.example",
          ipv6s: [tc.bytes],
        });
        const records = extractDnsResponseRecords(wire);
        const verdict = evaluateDnsSecurityResponse({
          queryDomain: "rebind-v6.attacker.example",
          records,
          isDomainBlocked: () => false,
        });
        expect(verdict.blocked, `Wire IPv6 rebinding for ${tc.label}`).toBe(true);
        expect(verdict.reason, `Wire IPv6 reason for ${tc.label}`).toBe("dns_rebinding");
      }

      // Public IPs and upstream 0.0.0.0 / :: sinkholes MUST NOT trigger dns_rebinding
      expect(isPrivateOrReservedIpv4("1.1.1.3")).toBe(false);
      expect(isPrivateOrReservedIpv4("93.184.216.34")).toBe(false);
      expect(isPrivateOrReservedIpv6("2606:4700:4700::1113")).toBe(false);
      expect(isPrivateOrReservedIpv6("::ffff:1.1.1.3")).toBe(false);

      const sinkholeWire = buildSyntheticDnsResponseWire({
        qname: "already-blocked.example",
        ipv4s: [[0, 0, 0, 0]],
      });
      expect(
        evaluateDnsSecurityResponse({
          queryDomain: "already-blocked.example",
          records: extractDnsResponseRecords(sinkholeWire),
          isDomainBlocked: () => false,
        })
      ).toEqual({ blocked: false, reason: "ok" });
    });

    it("blocks 100% of RFC 3492 Punycode homographs while allowing legitimate Hebrew IDNs", () => {
      const homographSpoofs = [
        "xn--80ak6aa92e.com", // аррӏе.com (Cyrillic)
        "xn--pypal-4ve.com", // pаypal.com (mixed Latin+Cyrillic)
        "xn--pple-43d.google-login.com",
        "g\u03bf\u03bfgle.com", // Greek omicron
        "\u03b1\u03c1\u03c1\u03b9\u03b5.com", // pure Greek confusables
        "xn--!!!.com", // malformed punycode
        "xn--.com", // empty punycode
        "sub.xn--80ak6aa92e.com",
      ];

      for (const spoof of homographSpoofs) {
        expect(isSuspiciousIdnHomograph(spoof), `Homograph missed: ${spoof}`).toBe(true);
      }

      const legitimateHebrewIdns = [
        "xn--4dbrk0ce.co.il", // ישראל.co.il
        "ישראל.co.il",
        "xn--9dbq2a.co.il", // קום.co.il
        "שומר.co.il",
        "דירשו.co.il",
        "ירושלים.org.il",
        "תורה.co.il",
      ];

      for (const hebrew of legitimateHebrewIdns) {
        expect(isSuspiciousIdnHomograph(hebrew), `Hebrew IDN false positive: ${hebrew}`).toBe(false);
      }
    });
  });

  describe("3. YouTube Restricted & SafeSearch VIP + Type 64/65 Stripping (240+ permutations)", () => {
    it("verifies 240 randomized YouTube Restricted (strict/moderate/off) and SafeSearch wire permutations", () => {
      const rng = createSeededRng(20261220);

      const ytHosts = [
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "youtubei.googleapis.com",
        "youtube.googleapis.com",
        "www.youtube-nocookie.com",
      ];
      const ytModes: YouTubeRestrictedMode[] = ["strict", "moderate", "off"];
      const googleHosts = [
        "google.com",
        "www.google.com",
        "m.google.com",
        "google.co.il",
        "www.google.co.il",
      ];
      const bingHosts = ["bing.com", "www.bing.com", "m.bing.com"];
      const qtypes = [DNS_QTYPE_A, DNS_QTYPE_AAAA, DNS_QTYPE_SVCB, DNS_QTYPE_HTTPS, 16]; // 16 = TXT

      let totalPermutations = 0;

      // 140 randomized YouTube Restricted permutations
      for (let i = 0; i < 140; i += 1) {
        const host = ytHosts[Math.floor(rng() * ytHosts.length)];
        const mode = ytModes[Math.floor(rng() * ytModes.length)];
        const qtype = qtypes[Math.floor(rng() * qtypes.length)];
        const txid = Math.floor(rng() * 0xffff);
        const rd = rng() > 0.5;
        const enforceSafeSearch = rng() > 0.5;

        const query = buildDnsQueryWire(host, qtype, txid, rd);
        const parsed = parseDnsQueryWire(query);
        expect(parsed).not.toBeNull();

        const res = buildSafeSearchWireOrNull(query, parsed!, enforceSafeSearch, {
          youtubeRestrictedMode: mode,
        });
        totalPermutations += 1;

        if (mode === "off" || qtype === 16) {
          expect(res, `YT ${host} mode=${mode} qtype=${qtype}`).toBeNull();
          continue;
        }

        expect(res, `YT ${host} mode=${mode} qtype=${qtype}`).not.toBeNull();
        const wire = res!;
        // Verify TXID & RD preservation and QR=1, NOERROR
        expect((wire[0] << 8) | wire[1]).toBe(txid);
        expect(wire[2] & 0x80).toBe(0x80);
        expect(Boolean(wire[2] & 0x01)).toBe(rd);
        expect(wire[3] & 0x0f).toBe(0); // RCODE = NOERROR

        if (qtype === DNS_QTYPE_SVCB || qtype === DNS_QTYPE_HTTPS) {
          // Type 64/65 stripped -> NODATA (ANCOUNT=0)
          expect((wire[6] << 8) | wire[7]).toBe(0);
        } else if (qtype === DNS_QTYPE_A) {
          expect((wire[6] << 8) | wire[7]).toBe(1);
          const expectedIpv4 = mode === "moderate" ? [216, 239, 38, 119] : [216, 239, 38, 120];
          expect(Array.from(wire.slice(-4))).toEqual(expectedIpv4);
        } else if (qtype === DNS_QTYPE_AAAA) {
          expect((wire[6] << 8) | wire[7]).toBe(1);
          const expectedLastByte = mode === "moderate" ? 0x77 : 0x78;
          expect(wire[wire.length - 1]).toBe(expectedLastByte);
        }
      }

      // 100 randomized Google & Bing SafeSearch permutations
      for (let i = 0; i < 100; i += 1) {
        const isBing = rng() > 0.65;
        const host = isBing
          ? bingHosts[Math.floor(rng() * bingHosts.length)]
          : googleHosts[Math.floor(rng() * googleHosts.length)];
        const qtype = qtypes[Math.floor(rng() * qtypes.length)];
        const enforceSafeSearch = rng() > 0.25;
        const txid = Math.floor(rng() * 0xffff);

        const query = buildDnsQueryWire(host, qtype, txid, true);
        const parsed = parseDnsQueryWire(query);
        expect(parsed).not.toBeNull();

        const res = buildSafeSearchWireOrNull(query, parsed!, enforceSafeSearch);
        totalPermutations += 1;

        if (!enforceSafeSearch || qtype === 16) {
          expect(res, `SafeSearch ${host} enforce=${enforceSafeSearch} qtype=${qtype}`).toBeNull();
          continue;
        }

        expect(res).not.toBeNull();
        const wire = res!;
        expect((wire[0] << 8) | wire[1]).toBe(txid);
        expect(wire[3] & 0x0f).toBe(0);

        if (qtype === DNS_QTYPE_SVCB || qtype === DNS_QTYPE_HTTPS) {
          expect((wire[6] << 8) | wire[7]).toBe(0); // Stripped NODATA
        } else if (qtype === DNS_QTYPE_A) {
          expect((wire[6] << 8) | wire[7]).toBe(1);
          const expectedIpv4 = isBing ? [204, 79, 197, 220] : [216, 239, 38, 120];
          expect(Array.from(wire.slice(-4))).toEqual(expectedIpv4);
        } else if (qtype === DNS_QTYPE_AAAA) {
          if (isBing) {
            expect((wire[6] << 8) | wire[7]).toBe(0); // Bing IPv6 -> NODATA
          } else {
            expect((wire[6] << 8) | wire[7]).toBe(1);
            expect(wire[wire.length - 1]).toBe(0x78);
          }
        }
      }

      expect(totalPermutations).toBe(240);
    });
  });

  describe("4. 168-Hour Weekly Schedule & Shabbat Simulation", () => {
    it("sweeps all 168 hours of the 7-day week across block_social, strict_focus, full_lock Shabbat, and overnight wraps", () => {
      const blockSocialRule: ScheduleRule = {
        id: "evening_social",
        labelHe: "חסימת רשתות בערב",
        labelEn: "Evening Social Block",
        enabled: true,
        days: [0, 1, 2, 3, 4],
        startTime: "18:00",
        endTime: "22:00",
        mode: "block_social",
      };

      const strictFocusRule: ScheduleRule = {
        id: "study_focus",
        labelHe: "שעות לימודים",
        labelEn: "Study Focus",
        enabled: true,
        days: [0, 1, 2, 3, 4],
        startTime: "08:00",
        endTime: "15:00",
        mode: "strict_focus",
      };

      const shabbatRule: ScheduleRule = {
        id: "shabbat_quiet",
        labelHe: "שבת",
        labelEn: "Shabbat Quiet",
        enabled: true,
        days: [5, 6],
        startTime: "17:00",
        endTime: "20:00",
        mode: "full_lock",
      };

      const overnightWrapRule: ScheduleRule = {
        id: "overnight_bedtime",
        labelHe: "שינה",
        labelEn: "Overnight Bedtime",
        enabled: true,
        days: [0, 1, 2, 3, 4, 6], // Includes Saturday night -> Sunday morning wrap!
        startTime: "22:00",
        endTime: "07:00",
        mode: "block_social",
      };

      let socialActiveHours = 0;
      let focusActiveHours = 0;
      let shabbatActiveHours = 0;
      let overnightActiveHours = 0;

      for (let day = 0; day < 7; day += 1) {
        for (let hour = 0; hour < 24; hour += 1) {
          const at = makeWeekDate(day, hour, 0);
          const prevDay = (day + 6) % 7;

          const expSocial = day <= 4 && hour >= 18 && hour < 22;
          const actSocial = isScheduleActiveAt(blockSocialRule, at);
          expect(actSocial, `block_social d=${day} h=${hour}`).toBe(expSocial);
          if (actSocial) socialActiveHours += 1;

          const expFocus = day <= 4 && hour >= 8 && hour < 15;
          const actFocus = isScheduleActiveAt(strictFocusRule, at);
          expect(actFocus, `strict_focus d=${day} h=${hour}`).toBe(expFocus);
          if (actFocus) focusActiveHours += 1;

          const expShabbat = (day === 5 && hour >= 17) || (day === 6 && hour < 20);
          const actShabbat = isScheduleActiveAt(shabbatRule, at);
          expect(actShabbat, `shabbat d=${day} h=${hour}`).toBe(expShabbat);
          if (actShabbat) shabbatActiveHours += 1;

          const expOvernight =
            (overnightWrapRule.days.includes(day) && hour >= 22) ||
            (overnightWrapRule.days.includes(prevDay) && hour < 7);
          const actOvernight = isScheduleActiveAt(overnightWrapRule, at);
          expect(actOvernight, `overnight d=${day} h=${hour}`).toBe(expOvernight);
          if (actOvernight) overnightActiveHours += 1;

          // Verify live policy escalation on representative transitions every 4 hours + Shabbat
          if (hour % 4 === 0 || expShabbat) {
            const liveFilter = deriveEffectiveDnsFilter(
              {
                level: "basic",
                schedules: [blockSocialRule, strictFocusRule, shabbatRule, overnightWrapRule],
              },
              at
            );

            expect(liveFilter.fullLockActive, `fullLock d=${day} h=${hour}`).toBe(expShabbat);
            expect(liveFilter.allowlistOnly, `allowlistOnly d=${day} h=${hour}`).toBe(expShabbat);

            if (expSocial || expFocus || expShabbat || expOvernight) {
              expect(evaluateDomainAgainstFilter("tiktok.com", liveFilter).blocked).toBe(true);
            } else {
              expect(evaluateDomainAgainstFilter("tiktok.com", liveFilter).blocked).toBe(false);
            }

            if (expFocus || expShabbat) {
              expect(evaluateDomainAgainstFilter("roblox.com", liveFilter).blocked).toBe(true);
            } else {
              expect(evaluateDomainAgainstFilter("roblox.com", liveFilter).blocked).toBe(false);
            }

            // Anti-lockout & emergency medical/Torah essentials stay reachable even in full_lock Shabbat
            expect(evaluateDomainAgainstFilter("shomer-plus.onrender.com", liveFilter).blocked).toBe(false);
            expect(evaluateDomainAgainstFilter("mda.org.il", liveFilter).blocked).toBe(false);
            expect(evaluateDomainAgainstFilter("dirshu.co.il", liveFilter).blocked).toBe(false);
          }
        }
      }

      expect(socialActiveHours).toBe(20); // 5 days * 4h
      expect(focusActiveHours).toBe(35); // 5 days * 7h
      expect(shabbatActiveHours).toBe(27); // Fri 17..23 (7h) + Sat 00..19 (20h)
      expect(overnightActiveHours).toBe(54); // 6 nights * 9h
    });
  });

  describe("5. High-Throughput Latency Benchmark (1,000 evaluations < 250ms)", () => {
    it("completes 1,000 deterministic domain filter evaluations in under 250ms (< 0.25ms/query)", () => {
      const kosherFilter = deriveEffectiveDnsFilter({
        level: "kosher",
        blockGoogleImages: true,
        enforceSafeSearch: true,
        customBlocklist: ["custom-blocked.example", "distraction.io"],
        customAllowlist: ["work-portal.co.il"],
      });

      const rng = createSeededRng(987654321);
      const corpus = [
        ...CRITICAL_KOSHER_ISRAELI_DOMAINS,
        "pornhub.com",
        "xvideos.com",
        "bet365.com",
        "tiktok.com",
        "instagram.com",
        "dns.google",
        "one.one.one.one",
        "images.google.com",
        "channels.whatsapp.com",
        "random-unlisted-site.com",
        "shop.example.org",
        "work-portal.co.il",
        "custom-blocked.example",
        "mail.google.com",
      ];

      // Pre-generate 1,000 queries so RNG overhead isn't counted in filter latency
      const queries: string[] = [];
      for (let i = 0; i < 1000; i += 1) {
        const base = corpus[Math.floor(rng() * corpus.length)];
        queries.push(i % 3 === 0 ? `sub${i % 17}.${base}` : base);
      }

      // Warm up JIT
      for (let i = 0; i < 50; i += 1) {
        evaluateDomainAgainstFilter(queries[i], kosherFilter);
      }

      const start = performance.now();
      let blockedCount = 0;
      let allowedCount = 0;
      for (let i = 0; i < 1000; i += 1) {
        const res = evaluateDomainAgainstFilter(queries[i], kosherFilter);
        if (res.blocked) blockedCount += 1;
        else allowedCount += 1;
      }
      const elapsedMs = performance.now() - start;

      expect(blockedCount + allowedCount).toBe(1000);
      expect(blockedCount).toBeGreaterThan(0);
      expect(allowedCount).toBeGreaterThan(0);
      expect(
        elapsedMs,
        `1,000 evaluations took ${elapsedMs.toFixed(2)}ms (limit: 250ms)`
      ).toBeLessThan(250);
    });
  });
});
