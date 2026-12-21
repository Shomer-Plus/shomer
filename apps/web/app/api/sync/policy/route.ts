import { NextResponse } from "next/server";
import { deriveAndroidHardeningSpec } from "@/lib/domain/android-hardening";
import { DEFAULT_WHATSAPP_CHANNEL_SELECTORS } from "@/lib/domain/android-provisioning";
import { deriveEffectiveDnsFilter } from "@/lib/domain/effective-blocklist";
import { SHOMER_ALWAYS_ACCESSIBLE_DOMAINS } from "@/lib/domain/emergency-allowlist";
import {
  deriveGoogleTabGuard,
  resolveAllowedAndroidPackages,
  resolveBlockedAndroidPackages,
} from "@/lib/domain/services-catalog";
import { getHouseholdService, ServiceError } from "@/lib/server/household-service";
import { enforceRateLimit, parseJsonBody } from "@/lib/server/http-utils";

function extractBearerToken(req: Request): string {
  const auth = req.headers.get("authorization") ?? "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

function buildSyncPayload(synced: NonNullable<Awaited<ReturnType<ReturnType<typeof getHouseholdService>["getPolicyByDeviceToken"]>>>) {
  const res = NextResponse.json({
    ...synced,
    channelGuardSelectors: DEFAULT_WHATSAPP_CHANNEL_SELECTORS,
    androidHardening: deriveAndroidHardeningSpec(synced.policy),
    alwaysAccessibleDomains: SHOMER_ALWAYS_ACCESSIBLE_DOMAINS,
    effectiveDnsFilter: deriveEffectiveDnsFilter(synced.policy),
    blockedAppPackages: resolveBlockedAndroidPackages(synced.policy),
    // "Explicit User Allow ALWAYS Wins": devices must never re-block these via offline defaults
    allowedAppPackages: resolveAllowedAndroidPackages(synced.policy),
    googleTabGuard: deriveGoogleTabGuard(synced.policy),
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function GET(req: Request) {
  const token = extractBearerToken(req);
  if (!token) {
    return NextResponse.json(
      { error: "Missing Bearer device token.", code: "MISSING_TOKEN" },
      { status: 401 }
    );
  }
  const synced = await getHouseholdService().getPolicyByDeviceToken(token);
  if (!synced) {
    return NextResponse.json(
      { error: "Unknown device token.", code: "UNKNOWN_DEVICE_TOKEN" },
      { status: 404 }
    );
  }
  return buildSyncPayload(synced);
}

export async function PATCH(req: Request) {
  const limited = enforceRateLimit(req, "sync-policy-patch", 30, 60_000);
  if (limited) return limited;

  const token = extractBearerToken(req);
  if (!token) {
    return NextResponse.json(
      { error: "Missing Bearer device token.", code: "MISSING_TOKEN" },
      { status: 401 }
    );
  }
  const parsed = await parseJsonBody<Record<string, unknown>>(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;
  try {
    const patch =
      body && typeof body === "object" && !Array.isArray(body) && "patch" in body
        ? ((body as { patch: unknown }).patch as Record<string, unknown>)
        : (body as Record<string, unknown>);
    const synced = await getHouseholdService().updatePolicyByDeviceToken(token, patch);
    return buildSyncPayload(synced);
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json(
        { error: err.message, code: err.code, ...(err.details ?? {}) },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Failed to update device policy.", code: "SYNC_PATCH_FAILED" },
      { status: 500 }
    );
  }
}
