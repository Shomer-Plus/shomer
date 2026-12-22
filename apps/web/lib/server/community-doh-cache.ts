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
const RETRY_COOLDOWN_MS = 5 * 60 * 1000; // 5 min backoff on CDN failure (prevents retry storms)
const FETCH_TIMEOUT_MS = 8_000;
const MAX_FEED_BYTES = 8 * 1024 * 1024; // 8 MB hard stream cap per feed
const MAX_DOMAINS_PER_FEED = 120_000;
const CATEGORY_DOMAIN_CAPS: Record<CommunityFeedCategory, number> = {
  adult: 200_000, // Full alphabet coverage (prevents truncating t-z like xvideos/xnxx/xhamster/youporn)
  gambling: 50_000,
  ads_trackers: 90_000,
  malware: 110_000,
};

interface FeedState {
  domains: Set<string>;
  lastLoadedAt: number;
  lastAttemptedAt: number;
  loading: boolean;
}

const feeds: Record<CommunityFeedCategory, FeedState> = {
  adult: { domains: new Set<string>(), lastLoadedAt: 0, lastAttemptedAt: 0, loading: false },
  gambling: { domains: new Set<string>(), lastLoadedAt: 0, lastAttemptedAt: 0, loading: false },
  ads_trackers: { domains: new Set<string>(), lastLoadedAt: 0, lastAttemptedAt: 0, loading: false },
  malware: { domains: new Set<string>(), lastLoadedAt: 0, lastAttemptedAt: 0, loading: false },
};
let refreshQueueRunning = false;

/**
 * Parses a plain-text newline-delimited domain list (HaGeZi / OISD format).
 * Skips comments (`#`, `!`), empty lines, and malformed entries.
 */
export function parseDomainListText(
  rawText: string,
  maxDomains: number = MAX_DOMAINS_PER_FEED
): Set<string> {
  const result = new Set<string>();
  let pos = 0;
  const len = rawText.length;
  while (pos < len && result.size < maxDomains) {
    let nl = rawText.indexOf("\n", pos);
    if (nl === -1) nl = len;
    const line = rawText.slice(pos, nl).trim().toLowerCase();
    pos = nl + 1;
    if (!line || line.startsWith("#") || line.startsWith("!")) continue;
    let candidate = line;
    const spaceIdx = line.search(/\s/);
    if (spaceIdx !== -1) {
      const first = line.slice(0, spaceIdx);
      if (first === "0.0.0.0" || first === "127.0.0.1") {
        const rest = line.slice(spaceIdx + 1).trim();
        const nextSpace = rest.search(/\s/);
        candidate = nextSpace === -1 ? rest : rest.slice(0, nextSpace);
      } else {
        candidate = first;
      }
    }
    candidate = candidate.replace(/\.+$/, "");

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
  state.lastAttemptedAt = Date.now();
  try {
    const res = await fetch(FEED_URLS[category], {
      method: "GET",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return;
    let text = "";
    const reader = res.body?.getReader();
    if (reader) {
      const decoder = new TextDecoder("utf-8");
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_FEED_BYTES) {
            await reader.cancel().catch(() => undefined);
            break;
          }
          text += decoder.decode(value, { stream: true });
        }
      }
      text += decoder.decode();
    } else {
      text = (await res.text()).slice(0, MAX_FEED_BYTES);
    }
    const parsed = parseDomainListText(text, CATEGORY_DOMAIN_CAPS[category]);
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
 * Lazily kicks off a serialized (1-at-a-time) non-blocking RAM refresh for stale community feeds.
 * Prevents 4x concurrent memory spikes on Render Free 512MB containers and enforces 5-min failure backoff.
 */
export function triggerCommunityFeedWarmup(now: number = Date.now()): void {
  if (process.env.NODE_ENV === "test") return;
  if (refreshQueueRunning) return;
  const stale: CommunityFeedCategory[] = [];
  for (const category of ["adult", "gambling", "ads_trackers", "malware"] as const) {
    const state = feeds[category];
    const isStale = state.lastLoadedAt === 0 || now - state.lastLoadedAt > REFRESH_INTERVAL_MS;
    const cooledDown = state.lastAttemptedAt === 0 || now - state.lastAttemptedAt >= RETRY_COOLDOWN_MS;
    if (!state.loading && isStale && cooledDown) {
      stale.push(category);
    }
  }
  if (stale.length === 0) return;
  refreshQueueRunning = true;
  void (async () => {
    try {
      for (const cat of stale) {
        await refreshCategoryInBackground(cat);
      }
    } finally {
      refreshQueueRunning = false;
    }
  })();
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
  feeds.adult = { domains: new Set<string>(), lastLoadedAt: 0, lastAttemptedAt: 0, loading: false };
  feeds.gambling = { domains: new Set<string>(), lastLoadedAt: 0, lastAttemptedAt: 0, loading: false };
  feeds.ads_trackers = { domains: new Set<string>(), lastLoadedAt: 0, lastAttemptedAt: 0, loading: false };
  feeds.malware = { domains: new Set<string>(), lastLoadedAt: 0, lastAttemptedAt: 0, loading: false };
  refreshQueueRunning = false;
}
