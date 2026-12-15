import { NextResponse } from "next/server";
import {
  buildNxDomainWire,
  buildSafeSearchWireOrNull,
  matchesDomainSuffix,
  parseDnsQueryWire,
} from "@/lib/domain/doh-wire";
import {
  deriveEffectiveDnsFilter,
  type EffectiveDnsFilter,
} from "@/lib/domain/effective-blocklist";
import { getHouseholdService } from "@/lib/server/household-service";

const POLICY_CACHE_TTL_MS = 15_000;
const policyCache = new Map<string, { expiresAt: number; filter: EffectiveDnsFilter }>();

const FALLBACK_UPSTREAM_DOH_URLS = [
  "https://family.cloudflare-dns.com/dns-query",
  "https://family.adguard-dns.com/dns-query",
  "https://doh.cleanbrowsing.org/doh/family-filter/",
] as const;

async function resolveFilterForToken(token: string): Promise<EffectiveDnsFilter> {
  const now = Date.now();
  const cached = policyCache.get(token);
  if (cached && cached.expiresAt > now) {
    return cached.filter;
  }

  let filter: EffectiveDnsFilter;
  try {
    const synced = await getHouseholdService().getPolicyByDeviceToken(token);
    filter = synced
      ? deriveEffectiveDnsFilter(synced.policy, new Date(now))
      : deriveEffectiveDnsFilter({ level: "family", enforceSafeSearch: true }, new Date(now));
  } catch {
    filter = deriveEffectiveDnsFilter({ level: "family", enforceSafeSearch: true }, new Date(now));
  }

  // Cap in-memory cache size to prevent unbounded growth
  if (policyCache.size > 2000) {
    policyCache.clear();
  }
  policyCache.set(token, { expiresAt: now + POLICY_CACHE_TTL_MS, filter });
  return filter;
}

function dnsMessageResponse(wire: Uint8Array): NextResponse {
  return new NextResponse(Buffer.from(wire), {
    status: 200,
    headers: {
      "Content-Type": "application/dns-message",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

async function handleDohWireQuery(token: string, queryWire: Uint8Array): Promise<NextResponse> {
  const parsed = parseDnsQueryWire(queryWire);
  if (!parsed) {
    return NextResponse.json({ error: "Invalid DNS wire query" }, { status: 400 });
  }

  const filter = await resolveFilterForToken(token);

  const isAllowed = matchesDomainSuffix(parsed.qname, filter.allowedDomains);
  const isBlocked = !isAllowed && matchesDomainSuffix(parsed.qname, filter.blockedDomains);

  if (isBlocked) {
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
  const { token } = await context.params;
  if (!token || token.length > 200) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }
  const bytes = new Uint8Array(await req.arrayBuffer());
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
