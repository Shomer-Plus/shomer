/**
 * Pure Domain Module: Hermetic Android Device Owner Hardening Spec (ADR-0009 / Issue #36).
 *
 * Deterministically derives the exact Android DevicePolicyManager anti-bypass
 * restrictions from a device's protection policy.
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export interface AndroidHardeningSpec {
  privateDnsHost: string;
  disallowConfigPrivateDns: boolean;
  disallowSafeBoot: boolean;
  disallowAddUser: boolean;
  disallowUnknownSources: boolean;
  disallowFactoryReset: boolean;
}

export interface HardeningPolicyInput {
  level: string;
  lockMode: "unlocked" | "guardian_pin" | "time_delay";
  allowRemoteUninstall: boolean;
  hideAppStore: boolean;
}

export const DEFAULT_PRIVATE_DNS_HOST = "family.cloudflare-dns.com";

export function deriveAndroidHardeningSpec(
  policy: HardeningPolicyInput
): AndroidHardeningSpec {
  const isLocked = policy.lockMode !== "unlocked" && !policy.allowRemoteUninstall;
  const isStrictOrKosher = policy.level === "kosher" || policy.level === "strict";

  return {
    privateDnsHost: DEFAULT_PRIVATE_DNS_HOST,
    disallowConfigPrivateDns: isLocked || isStrictOrKosher,
    disallowSafeBoot: isLocked || isStrictOrKosher,
    disallowAddUser: isLocked || isStrictOrKosher,
    disallowUnknownSources: isLocked || policy.hideAppStore || isStrictOrKosher,
    // Factory reset lock is only enabled when explicitly protected by Guardian PIN / Time Delay
    disallowFactoryReset: isLocked,
  };
}
