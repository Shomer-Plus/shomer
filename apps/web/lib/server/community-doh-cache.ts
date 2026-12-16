/**
 * Server-Side RAM-Only Zero-Log Community Blocklist Cache (ADR-0021 / ADR-0023).
 *
 * Enriches `/api/doh/[token]` in `cloud_zero_log_doh` mode with HaGeZi
 * open-source NSFW, Gambling, and Multi-Light Ads/Trackers feeds stored strictly
 * in volatile RAM (all live-verified `wildcard/*-onlydomains.txt` URLs).
 *
 * ZERO-LOG CONTRACT:
 * - Never writes queried domains to disk, PostgreSQL, or stdout/stderr.
 * - Never blocks DNS resolution while refreshing feeds (non-blocking background refresh).
 * - Caps in-memory sets to stay well within Render Free 512MB RAM limits.
 */

export type CommunityFeedCategory = "adult" | "gambling" | "ads_trackers" | "malware";

const FEED_URLS: Record<CommunityFeedCategory, string> = {
  adult: "https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/wildcard/nsfw-onlydomains.txt",
  gambling: "https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/wildcard/gambling.mini-onlydomains.txt",
  ads_trackers: "https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/wildcard/light-onlydomains.txt",
  malware: "https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/wildcard/tif.mini-onlydomains.txt",
};

const REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
const FETCH_TIMEOUT_MS = 8_000;
const MAX_DOMAINS_PER_FEED = 120_000;

interface FeedState {
  domains: Set<string>;
  lastLoadedAt: number;
  loading: boolean;
}

const feeds: Record<CommunityFeedCategory, FeedState> = {
  adult: { domains: new Set<string>(), lastLoadedAt: 0, loading: false },
  gambling: { domains: new Set<string>(), lastLoadedAt: 0, loading: false },
  ads_trackers: { domains: new Set<string>(), lastLoadedAt: 0, loading: false },
  malware: { domains: new Set<string>(), lastLoadedAt: 0, loading: false },
};

/**
 * Parses a plain-text newline-delimited domain list (HaGeZi / OISD format).
 * Skips comments (`#`, `!`), empty lines, and malformed entries.
 */
export function parseDomainListText(
  rawText: string,
  maxDomains: number = MAX_DOMAINS_PER_FEED
): Set<string> {
  const result = new Set<string>();
  const lines = rawText.split(/\r?\n/);
  for (const rawLine of lines) {
    if (result.size >= maxDomains) break;
    const line = rawLine.trim().toLowerCase();
    if (!line || line.startsWith("#") || line.startsWith("!")) continue;
    const parts = line.split(/\s+/);
    const candidate = (parts.length >= 2 && (parts[0] === "0.0.0.0" || parts[0] === "127.0.0.1")
      ? parts[1]
      : parts[0]
    ).replace(/\.+$/, "");

    if (
      candidate.length >= 3 &&
      candidate.length <= 253 &&
      candidate.includes(".") &&
      /^[a-z0-9.-]+$/.test(candidate)
    ) {
      result.add(candidate);
    }
  }
  return result;
}

/**
 * O(labels) suffix check: returns true if `domain` or any parent suffix is in `set`.
 */
export function matchDomainInSet(rawDomain: string, set: ReadonlySet<string>): boolean {
  if (set.size === 0) return false;
  const normalized = rawDomain.trim().toLowerCase().replace(/\.+$/, "");
  if (!normalized) return false;
  if (set.has(normalized)) return true;

  let dotIdx = normalized.indexOf(".");
  while (dotIdx !== -1 && dotIdx < normalized.length - 1) {
    const suffix = normalized.slice(dotIdx + 1);
    if (set.has(suffix)) return true;
    dotIdx = normalized.indexOf(".", dotIdx + 1);
  }
  return false;
}

async function refreshCategoryInBackground(category: CommunityFeedCategory): Promise<void> {
  const state = feeds[category];
  if (state.loading) return;
  state.loading = true;
  try {
    const res = await fetch(FEED_URLS[category], {
      method: "GET",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return;
    const text = await res.text();
    const parsed = parseDomainListText(text, MAX_DOMAINS_PER_FEED);
    if (parsed.size > 0) {
      state.domains = parsed;
      state.lastLoadedAt = Date.now();
    }
  } catch {
    // Graceful fallback: never fail DNS queries if community CDN is temporarily unreachable
  } finally {
    state.loading = false;
  }
}

/**
 * Lazily kicks off a non-blocking RAM refresh for stale community feeds.
 * Safe to call on every DoH request — O(1) timestamp check when warm.
 */
export function triggerCommunityFeedWarmup(now: number = Date.now()): void {
  if (process.env.NODE_ENV === "test") return;
  for (const category of ["adult", "gambling", "ads_trackers", "malware"] as const) {
    const state = feeds[category];
    if (!state.loading && now - state.lastLoadedAt > REFRESH_INTERVAL_MS) {
      void refreshCategoryInBackground(category);
    }
  }
}

/**
 * Checks whether a queried domain is blocked by the RAM-only community feeds.
 * Strictly zero-log: never emits or stores the queried domain.
 */
export function isBlockedByCommunityFeed(
  rawDomain: string,
  options: { adult: boolean; gambling: boolean; ads_trackers?: boolean; malware?: boolean }
): boolean {
  if (options.adult && matchDomainInSet(rawDomain, feeds.adult.domains)) {
    return true;
  }
  if (options.gambling && matchDomainInSet(rawDomain, feeds.gambling.domains)) {
    return true;
  }
  if (options.ads_trackers && matchDomainInSet(rawDomain, feeds.ads_trackers.domains)) {
    return true;
  }
  if (options.malware && matchDomainInSet(rawDomain, feeds.malware.domains)) {
    return true;
  }
  return false;
}

export function getCommunityFeedStats(): Record<CommunityFeedCategory, number> {
  return {
    adult: feeds.adult.domains.size,
    gambling: feeds.gambling.domains.size,
    ads_trackers: feeds.ads_trackers.domains.size,
    malware: feeds.malware.domains.size,
  };
}

/** Test-only helper to inject deterministic RAM sets without network I/O. */
export function _setCommunityFeedForTest(
  category: CommunityFeedCategory,
  domains: Iterable<string>
): void {
  feeds[category].domains = new Set(Array.from(domains, (d) => d.trim().toLowerCase()));
  feeds[category].lastLoadedAt = Date.now();
}

export function _resetCommunityFeedForTest(): void {
  feeds.adult = { domains: new Set<string>(), lastLoadedAt: 0, loading: false };
  feeds.gambling = { domains: new Set<string>(), lastLoadedAt: 0, loading: false };
  feeds.ads_trackers = { domains: new Set<string>(), lastLoadedAt: 0, loading: false };
  feeds.malware = { domains: new Set<string>(), lastLoadedAt: 0, loading: false };
}
