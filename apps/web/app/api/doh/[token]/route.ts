import { NextResponse } from "next/server";
import {
  buildNxDomainWire,
  buildSafeSearchWireOrNull,
  parseDnsQueryWire,
} from "@/lib/domain/doh-wire";
import {
  evaluateDnsSecurityResponse,
  extractDnsResponseRecords,
  isSuspiciousIdnHomograph,
} from "@/lib/domain/dns-security";
import {
  deriveEffectiveDnsFilter,
  evaluateDomainAgainstFilter,
  type EffectiveDnsFilter,
} from "@/lib/domain/effective-blocklist";
import { isShomerCriticalDomain } from "@/lib/domain/emergency-allowlist";
import {
  isBlockedByCommunityFeed,
  matchDomainInSet,
  triggerCommunityFeedWarmup,
} from "@/lib/server/community-doh-cache";
import { getHouseholdService } from "@/lib/server/household-service";
import { enforceRateLimit } from "@/lib/server/http-utils";
import { levelBaselineCategories } from "@/lib/domain/services-catalog";

interface CachedDohPolicy {
  expiresAt: number;
  filter: EffectiveDnsFilter;
  explicitAllowedSet: ReadonlySet<string>;
  checkAdultFeed: boolean;
  checkGamblingFeed: boolean;
  checkAdsFeed: boolean;
}

const POLICY_CACHE_TTL_MS = 15_000;
const policyCache = new Map<string, CachedDohPolicy>();

const FALLBACK_UPSTREAM_DOH_URLS = [
  "https://family.cloudflare-dns.com/dns-query",
  "https://family.adguard-dns.com/dns-query",
  "https://doh.cleanbrowsing.org/doh/family-filter/",
] as const;

async function resolveFilterForToken(token: string): Promise<CachedDohPolicy> {
  const now = Date.now();
  const cached = policyCache.get(token);
  if (cached && cached.expiresAt > now) {
    // True LRU recency refresh
    policyCache.delete(token);
    policyCache.set(token, cached);
    return cached;
  }

  let filter: EffectiveDnsFilter;
  let checkAdultFeed = true;
  let checkGamblingFeed = true;
  let checkAdsFeed = true;
  let foundDevice = false;
  try {
    const service = getHouseholdService();
    const synced =
      (await service.getPolicyByDeviceToken(token)) ??
      (token.startsWith("dev_") ? await service.getPolicyByDeviceId(token) : null);
    if (synced) {
      foundDevice = true;
      filter = deriveEffectiveDnsFilter(synced.policy, new Date(now));
      const lvl = synced.policy.level;
      const effectiveCats = new Set([
        ...levelBaselineCategories(lvl),
        ...(synced.policy.enabledCategories ?? []),
      ]);
      checkAdultFeed = effectiveCats.has("adult");
      checkGamblingFeed = effectiveCats.has("gambling");
      checkAdsFeed = effectiveCats.has("ads_trackers");
    } else {
      filter = deriveEffectiveDnsFilter({ level: "family", enforceSafeSearch: true }, new Date(now));
    }
  } catch {
    filter = deriveEffectiveDnsFilter({ level: "family", enforceSafeSearch: true }, new Date(now));
  }

  const entry: CachedDohPolicy = {
    expiresAt: now + POLICY_CACHE_TTL_MS,
    filter,
    explicitAllowedSet: new Set(filter.explicitAllowedDomains),
    checkAdultFeed,
    checkGamblingFeed,
    checkAdsFeed,
  };

  // Only cache valid devices so random unauthenticated tokens cannot evict real households
  if (foundDevice) {
    if (policyCache.size >= 2000) {
      const oldestKey = policyCache.keys().next().value;
      if (oldestKey !== undefined) {
        policyCache.delete(oldestKey);
      }
    }
    policyCache.set(token, entry);
  }
  return entry;
}

function dnsMessageResponse(wire: Uint8Array): NextResponse {
  return new NextResponse(Buffer.from(wire), {
    status: 200,
    headers: {
      "Content-Type": "application/dns-message",
      "Cache-Control": "no-store, max-age=0",
      "X-Shomer-Zero-Log": "true",
    },
  });
}

async function handleDohWireQuery(token: string, queryWire: Uint8Array): Promise<NextResponse> {
  // ZERO-LOG CONTRACT (ADR-0021): never log parsed.qname to console, disk, or DB.
  triggerCommunityFeedWarmup();

  const parsed = parseDnsQueryWire(queryWire);
  if (!parsed) {
    return NextResponse.json({ error: "Invalid DNS wire query" }, { status: 400 });
  }

  const resolved = await resolveFilterForToken(token);
  const { filter } = resolved;

  const decision = evaluateDomainAgainstFilter(parsed.qname, filter);
  if (decision.blocked || isSuspiciousIdnHomograph(parsed.qname)) {
    return dnsMessageResponse(buildNxDomainWire(queryWire, parsed.questionEndOffset));
  }

  // RAM-only HaGeZi community enrichment (explicit user overrides & Shomer critical hosts still bypass,
  // while broad KOSHER_ESSENTIAL_ALLOWLIST parents like google.com do NOT bypass ad/NSFW feeds!)
  if (
    !isShomerCriticalDomain(parsed.qname) &&
    !matchDomainInSet(parsed.qname, resolved.explicitAllowedSet) &&
    isBlockedByCommunityFeed(parsed.qname, {
      adult: resolved.checkAdultFeed,
      gambling: resolved.checkGamblingFeed,
      ads_trackers: resolved.checkAdsFeed,
      malware: true,
    })
  ) {
    return dnsMessageResponse(buildNxDomainWire(queryWire, parsed.questionEndOffset));
  }

  const safeSearchWire = buildSafeSearchWireOrNull(queryWire, parsed, filter.enforceSafeSearch);
  if (safeSearchWire) {
    return dnsMessageResponse(safeSearchWire);
  }

  const upstreams =
    filter.upstreamDohUrls.length > 0 ? filter.upstreamDohUrls : FALLBACK_UPSTREAM_DOH_URLS;

  for (const upstreamUrl of upstreams) {
    try {
      const upstreamRes = await fetch(upstreamUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/dns-message",
          Accept: "application/dns-message",
        },
        body: Buffer.from(queryWire),
        signal: AbortSignal.timeout(3500),
      });
      if (upstreamRes.ok) {
        const upstreamBytes = new Uint8Array(await upstreamRes.arrayBuffer());
        // ADR-0032 Phase 2: CNAME Uncloaking + DNS Rebinding Shield before returning to device
        if (
          !isShomerCriticalDomain(parsed.qname) &&
          !matchDomainInSet(parsed.qname, resolved.explicitAllowedSet)
        ) {
          const records = extractDnsResponseRecords(upstreamBytes);
          const securityVerdict = evaluateDnsSecurityResponse({
            queryDomain: parsed.qname,
            records,
            isDomainBlocked: (candidate) =>
              evaluateDomainAgainstFilter(candidate, filter).blocked ||
              isBlockedByCommunityFeed(candidate, {
                adult: resolved.checkAdultFeed,
                gambling: resolved.checkGamblingFeed,
                ads_trackers: resolved.checkAdsFeed,
                malware: true,
              }),
          });
          if (securityVerdict.blocked) {
            return dnsMessageResponse(buildNxDomainWire(queryWire, parsed.questionEndOffset));
          }
        }
        return dnsMessageResponse(upstreamBytes);
      }
    } catch {
      // Fail over cleanly to the next family-safe DoH upstream
    }
  }
  return NextResponse.json({ error: "All family-safe upstream DoH resolvers failed" }, { status: 502 });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const limited = enforceRateLimit(req, "doh-query", 600, 60_000);
  if (limited) return limited;

  const { token } = await context.params;
  if (!token || token.length > 200) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }
  // Hard pre-check on Content-Length + bounded stream read to prevent unauthenticated OOM DoS
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (!Number.isFinite(declared) || declared < 12 || declared > 4096) {
      return NextResponse.json({ error: "Invalid DNS payload size" }, { status: 400 });
    }
  }
  const reader = req.body?.getReader();
  let bytes: Uint8Array;
  if (reader) {
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > 4096) {
          await reader.cancel().catch(() => undefined);
          return NextResponse.json({ error: "Invalid DNS payload size" }, { status: 413 });
        }
        chunks.push(value);
      }
    }
    bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    bytes = new Uint8Array(await req.arrayBuffer());
  }
  if (bytes.length < 12 || bytes.length > 4096) {
    return NextResponse.json({ error: "Invalid DNS payload size" }, { status: 400 });
  }
  return handleDohWireQuery(token, bytes);
}

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length > 200) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }
  const url = new URL(req.url);
  const dnsParam = url.searchParams.get("dns");
  if (!dnsParam) {
    return NextResponse.json(
      { ok: true, protocol: "RFC 8484 DNS-over-HTTPS", service: "shomer-doh" },
      { status: 200 }
    );
  }
  const limited = enforceRateLimit(req, "doh-query", 600, 60_000);
  if (limited) return limited;

  if (dnsParam.length > 5500 || !/^[A-Za-z0-9_-]+$/.test(dnsParam)) {
    return NextResponse.json({ error: "Invalid base64url dns parameter" }, { status: 400 });
  }
  try {
    const padded = dnsParam.replace(/-/g, "+").replace(/_/g, "/");
    const wire = new Uint8Array(Buffer.from(padded, "base64"));
    if (wire.length < 12 || wire.length > 4096) {
      return NextResponse.json({ error: "Invalid DNS payload size" }, { status: 400 });
    }
    return handleDohWireQuery(token, wire);
  } catch {
    return NextResponse.json({ error: "Invalid base64url dns parameter" }, { status: 400 });
  }
}
