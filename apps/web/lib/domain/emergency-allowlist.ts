/**
 * Pure Domain Module: Always-Accessible Shomer+ Emergency Allowlist.
 *
 * Critical Anti-Lockout Invariant:
 * Regardless of protection profile, strictness level, or custom blocklist,
 * the Shomer+ control plane and recovery endpoints MUST ALWAYS remain
 * reachable so users can manage policies, request unblocks, or trigger
 * emergency removal / recovery at any time.
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export const SHOMER_ALWAYS_ACCESSIBLE_DOMAINS: readonly string[] = [
  "shomer-plus.onrender.com",
  "shomer.app",
  "www.shomer.app",
] as const;

export function isShomerCriticalDomain(hostnameOrUrl: string): boolean {
  const cleaned = hostnameOrUrl
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
  if (!cleaned) return false;

  return SHOMER_ALWAYS_ACCESSIBLE_DOMAINS.some(
    (d) => cleaned === d || cleaned.endsWith(`.${d}`)
  );
}

/**
 * Sanitizes any custom blocklist/allowlist pair so Shomer+ control-plane
 * domains can never be blocked and are always present in the allowlist.
 */
export function enforceShomerCriticalAllowlist(
  blocklist: readonly string[],
  allowlist: readonly string[]
): { customBlocklist: string[]; customAllowlist: string[] } {
  const safeBlocklist = blocklist.filter((entry) => !isShomerCriticalDomain(entry));
  const mergedAllowlist = Array.from(
    new Set([...allowlist, ...SHOMER_ALWAYS_ACCESSIBLE_DOMAINS])
  );
  return {
    customBlocklist: safeBlocklist,
    customAllowlist: mergedAllowlist,
  };
}
