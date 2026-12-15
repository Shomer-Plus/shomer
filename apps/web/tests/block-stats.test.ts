import { describe, expect, it } from "vitest";
import {
  sanitizeBlockStats,
  summarizeBlockStats,
} from "../lib/domain/block-stats";

describe("Privacy-Preserving Aggregate Block Stats (ADR-0010)", () => {
  it("strips any raw URLs, hostnames, or unknown keys and clamps invalid numbers", () => {
    const sanitized = sanitizeBlockStats({
      counts: {
        social: 24,
        youtube: 10.9,
        adult: -5,
        malware: Number.NaN,
        gambling: 9_999_999,
        visitedUrl: "https://private-bank.co.il/account",
        allowedDomains: ["leumi.co.il"],
      },
      lastUpdatedAt: "2026-12-15T12:00:00.000Z",
    });

    expect(sanitized.counts).toEqual({
      adult: 0,
      social: 24,
      youtube: 10,
      images: 0,
      malware: 0,
      gambling: 1_000_000,
      custom: 0,
    });
    expect("visitedUrl" in sanitized.counts).toBe(false);
    expect("allowedDomains" in sanitized.counts).toBe(false);
    expect(sanitized.lastUpdatedAt).toBe("2026-12-15T12:00:00.000Z");
  });

  it("summarizes total blocks and sorted category percentages cleanly", () => {
    const stats = sanitizeBlockStats({
      counts: {
        social: 30,
        youtube: 15,
        images: 5,
      },
    });
    const summary = summarizeBlockStats(stats);
    expect(summary.totalBlocked).toBe(50);
    expect(summary.breakdown.map((b) => b.id)).toEqual(["social", "youtube", "images"]);
    expect(summary.breakdown[0].percent).toBe(60);
    expect(summary.breakdown[1].percent).toBe(30);
    expect(summary.breakdown[2].percent).toBe(10);
  });

  it("handles empty or null inputs safely", () => {
    const summary = summarizeBlockStats(sanitizeBlockStats(null));
    expect(summary.totalBlocked).toBe(0);
    expect(summary.breakdown).toEqual([]);
  });
});
