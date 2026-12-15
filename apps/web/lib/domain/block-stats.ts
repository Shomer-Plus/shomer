/**
 * Pure Domain Module: Privacy-Preserving Aggregate Block Stats (ADR-0010 / Issue #37).
 *
 * Strict Privacy Invariant:
 * - Only accepts integer counters for canonical blocked categories.
 * - NEVER stores, logs, or accepts visited URLs, hostnames, allowed sites, or queries.
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export type BlockStatCategory =
  | "adult"
  | "social"
  | "youtube"
  | "images"
  | "malware"
  | "gambling"
  | "custom";

export interface BlockStatCategoryMeta {
  id: BlockStatCategory;
  labelHe: string;
  labelEn: string;
}

export const BLOCK_STAT_CATEGORIES: readonly BlockStatCategoryMeta[] = [
  { id: "social", labelHe: "רשתות חברתיות", labelEn: "Social Media" },
  { id: "youtube", labelHe: "YouTube ווידאו", labelEn: "YouTube & Video" },
  { id: "images", labelHe: "תמונות גוגל", labelEn: "Google Images" },
  { id: "adult", labelHe: "תוכן למבוגרים", labelEn: "Adult Content" },
  { id: "malware", labelHe: "נוזקות ופישינג", labelEn: "Malware & Phishing" },
  { id: "gambling", labelHe: "הימורים", labelEn: "Gambling" },
  { id: "custom", labelHe: "רשימה אישית", labelEn: "Custom Blocklist" },
] as const;

export type CategoryBlockCounts = Record<BlockStatCategory, number>;

export interface PrivacyBlockStats {
  counts: CategoryBlockCounts;
  lastUpdatedAt: string | null;
}

export interface BlockStatsSummary {
  totalBlocked: number;
  breakdown: Array<{
    id: BlockStatCategory;
    labelHe: string;
    labelEn: string;
    count: number;
    percent: number;
  }>;
}

const MAX_SAFE_COUNT = 1_000_000;

export function createEmptyBlockCounts(): CategoryBlockCounts {
  return {
    adult: 0,
    social: 0,
    youtube: 0,
    images: 0,
    malware: 0,
    gambling: 0,
    custom: 0,
  };
}

/**
 * Strictly sanitizes untrusted telemetry input: strips any non-canonical keys
 * (e.g. raw URLs, domains, search terms) and clamps counts to safe non-negative integers.
 */
export function sanitizeBlockStats(input: unknown): PrivacyBlockStats {
  const counts = createEmptyBlockCounts();
  let lastUpdatedAt: string | null = null;

  if (input && typeof input === "object") {
    const obj = input as Record<string, unknown>;
    const rawCounts =
      obj.counts && typeof obj.counts === "object"
        ? (obj.counts as Record<string, unknown>)
        : obj;

    for (const meta of BLOCK_STAT_CATEGORIES) {
      const val = Number(rawCounts[meta.id]);
      if (Number.isFinite(val) && val > 0) {
        counts[meta.id] = Math.min(MAX_SAFE_COUNT, Math.floor(val));
      }
    }

    if (typeof obj.lastUpdatedAt === "string" && !Number.isNaN(Date.parse(obj.lastUpdatedAt))) {
      lastUpdatedAt = obj.lastUpdatedAt;
    }
  }

  return { counts, lastUpdatedAt };
}

export function summarizeBlockStats(stats: PrivacyBlockStats): BlockStatsSummary {
  const totalBlocked = BLOCK_STAT_CATEGORIES.reduce(
    (sum, meta) => sum + (stats.counts[meta.id] ?? 0),
    0
  );

  const breakdown = BLOCK_STAT_CATEGORIES.map((meta) => {
    const count = stats.counts[meta.id] ?? 0;
    const percent = totalBlocked > 0 ? Math.round((count / totalBlocked) * 100) : 0;
    return {
      id: meta.id,
      labelHe: meta.labelHe,
      labelEn: meta.labelEn,
      count,
      percent,
    };
  })
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count);

  return { totalBlocked, breakdown };
}
