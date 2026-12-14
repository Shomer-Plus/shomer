/**
 * Pure Domain Module: Provisioning Sessions & Enforcement Mode Mapping (Slice 3 / Issue #4).
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export type ProvisioningPlatform = "ios_supervised" | "android_device_owner" | "windows";

export type EnforcementMode = "dns_only" | "supervised_mdm" | "device_owner";

export type ProvisioningStatus = "pending" | "enrolled" | "expired";

export type ProvisioningTokenEvaluation = "valid" | "expired" | "already_used";

export const VALID_PROVISIONING_PLATFORMS: readonly ProvisioningPlatform[] = [
  "ios_supervised",
  "android_device_owner",
  "windows",
] as const;

export function isValidProvisioningPlatform(value: unknown): value is ProvisioningPlatform {
  return (
    typeof value === "string" &&
    (VALID_PROVISIONING_PLATFORMS as readonly string[]).includes(value)
  );
}

export function defaultEnforcementModeForPlatform(platform: ProvisioningPlatform): EnforcementMode {
  switch (platform) {
    case "ios_supervised":
      return "supervised_mdm";
    case "android_device_owner":
      return "device_owner";
    case "windows":
      return "dns_only";
  }
}

export function devicePlatformForProvisioning(
  platform: ProvisioningPlatform
): "ios" | "android" | "windows" {
  switch (platform) {
    case "ios_supervised":
      return "ios";
    case "android_device_owner":
      return "android";
    case "windows":
      return "windows";
  }
}

export function evaluateProvisioningTokenState(
  session: { status: ProvisioningStatus; expiresAt: string },
  nowMs: number = Date.now()
): ProvisioningTokenEvaluation {
  if (session.status === "enrolled") {
    return "already_used";
  }
  const expiresMs = Date.parse(session.expiresAt);
  if (session.status === "expired" || !Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    return "expired";
  }
  return "valid";
}
