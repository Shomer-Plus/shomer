interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let lastPrune = Date.now();

function pruneExpired(now: number): void {
  if (now - lastPrune < 60_000) return;
  lastPrune = now;
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  opts: { limit: number; windowMs: number }
): RateLimitResult {
  const now = Date.now();
  pruneExpired(now);

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, opts.limit - 1),
      retryAfterSeconds: 0,
    };
  }

  existing.count += 1;
  if (existing.count > opts.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, opts.limit - existing.count),
    retryAfterSeconds: 0,
  };
}

export function getClientIp(req: Request): string {
  // Prefer reverse-proxy-overwritten headers (Cloudflare / Render) before X-Forwarded-For
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const trueClientIp = req.headers.get("true-client-ip")?.trim();
  if (trueClientIp) return trueClientIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  // Use the rightmost entry in X-Forwarded-For (appended by the trusted edge proxy),
  // never the attacker-spoofable leftmost entry.
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost) return rightmost;
  }
  return "unknown";
}

export function resetRateLimits(): void {
  buckets.clear();
}
