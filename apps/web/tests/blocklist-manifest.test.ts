import { describe, expect, it } from "vitest";
import {
  compileDomainSet,
  matchDomainInSet,
  normalizeBlocklistLine,
  parseBlocklistManifest,
  validateBlocklistCanaries,
} from "../lib/domain/blocklist-manifest";

describe("normalizeBlocklistLine (ADR-0032)", () => {
  it("normalizes plain, hosts, AdBlock, and wildcard entries", () => {
    expect(normalizeBlocklistLine("Example.COM.")).toBe("example.com");
    expect(normalizeBlocklistLine("0.0.0.0 bad-adult.example")).toBe("bad-adult.example");
    expect(normalizeBlocklistLine("127.0.0.1 tracker.net # comment")).toBe("tracker.net");
    expect(normalizeBlocklistLine("||ads.example.org^")).toBe("ads.example.org");
    expect(normalizeBlocklistLine("*.vpn-bypass.io")).toBe("vpn-bypass.io");
  });

  it("ignores comments, blank lines, localhost, and path rules", () => {
    expect(normalizeBlocklistLine("")).toBeNull();
    expect(normalizeBlocklistLine("# HaGeZi header")).toBeNull();
    expect(normalizeBlocklistLine("! OISD comment")).toBeNull();
    expect(normalizeBlocklistLine("127.0.0.1 localhost")).toBeNull();
    expect(normalizeBlocklistLine("||example.com/banner.js^")).toBeNull();
  });
});

describe("compileDomainSet & matchDomainInSet", () => {
  it("deduplicates entries and matches exact and subdomain suffixes", () => {
    const set = compileDomainSet([
      "0.0.0.0 adult-site.example",
      "||adult-site.example^",
      "tracker.ads.net",
    ]);
    expect(set.size).toBe(2);
    expect(matchDomainInSet("adult-site.example", set)).toBe("adult-site.example");
    expect(matchDomainInSet("cdn.video.adult-site.example.", set)).toBe("adult-site.example");
    expect(matchDomainInSet("dirshu.co.il", set)).toBeNull();
  });
});

describe("validateBlocklistCanaries", () => {
  it("passes when adult canaries are blocked and Israeli essentials stay open", () => {
    const set = compileDomainSet(["bad-adult.test", "phishing.test"]);
    const res = validateBlocklistCanaries(set, {
      mustBlock: ["www.bad-adult.test", "phishing.test"],
      mustAllow: ["dirshu.co.il", "gov.il", "google.com"],
    });
    expect(res.passed).toBe(true);
    expect(res.missingBlocks).toEqual([]);
    expect(res.falsePositives).toEqual([]);
  });

  it("fails immediately if a critical allowlist domain is falsely blocked", () => {
    const set = compileDomainSet(["bad-adult.test", "gov.il"]);
    const res = validateBlocklistCanaries(set, {
      mustBlock: ["bad-adult.test"],
      mustAllow: ["dirshu.co.il", "gov.il"],
    });
    expect(res.passed).toBe(false);
    expect(res.falsePositives).toEqual(["gov.il"]);
  });
});

describe("parseBlocklistManifest", () => {
  it("validates a well-formed SHA-256 manifest and rejects malformed hashes", () => {
    const sha = "a".repeat(64);
    const valid = parseBlocklistManifest({
      schemaVersion: 1,
      generatedAt: "2026-12-19T03:00:00Z",
      totalDomains: 120000,
      packs: [
        {
          category: "nsfw",
          fileName: "nsfw.txt.gz",
          domainCount: 120000,
          gzipBytes: 980000,
          sha256: sha,
          sourceName: "HaGeZi NSFW",
          sourceUrl: "https://github.com/hagezi/dns-blocklists",
        },
        {
          category: "native_telemetry",
          fileName: "native_telemetry.txt.gz",
          domainCount: 1850,
          gzipBytes: 18400,
          sha256: sha,
          sourceName: "HaGeZi Native OS Trackers",
          sourceUrl: "https://github.com/hagezi/dns-blocklists#native",
        },
        {
          category: "nrd_crypto",
          fileName: "nrd_crypto.txt.gz",
          domainCount: 64000,
          gzipBytes: 420000,
          sha256: sha,
          sourceName: "HaGeZi Threat Intelligence & Cryptojacking / NRD Protection",
          sourceUrl: "https://github.com/hagezi/dns-blocklists#tif",
        },
      ],
    });
    expect(valid?.packs[0]?.sha256).toBe(sha);
    expect(valid?.packs.map((p) => p.category)).toEqual([
      "nsfw",
      "native_telemetry",
      "nrd_crypto",
    ]);

    const invalid = parseBlocklistManifest({
      schemaVersion: 1,
      generatedAt: "2026-12-19T03:00:00Z",
      totalDomains: 1,
      packs: [
        {
          category: "nsfw",
          fileName: "nsfw.txt.gz",
          domainCount: 1,
          gzipBytes: 100,
          sha256: "not-a-sha256",
          sourceName: "HaGeZi NSFW",
          sourceUrl: "https://github.com/hagezi/dns-blocklists",
        },
      ],
    });
    expect(invalid).toBeNull();
  });
});
