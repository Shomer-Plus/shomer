import { NextResponse } from "next/server";
import { getHouseholdService } from "@/lib/server/household-service";
import {
  enforceGuardianPinRateLimit,
  enforceRateLimit,
  errorToResponse,
  parseJsonBody,
} from "@/lib/server/http-utils";

/**
 * Authenticated device endpoint allowing Windows/Android clients to verify a Guardian PIN
 * against the server's scrypt hash without exposing `guardianPinHash` in sync payloads.
 */
export async function POST(req: Request) {
  const ipLimited = enforceRateLimit(req, "sync-verify-pin", 20, 15 * 60 * 1000);
  if (ipLimited) return ipLimited;

  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json(
      { error: "Missing Bearer device token.", code: "MISSING_TOKEN" },
      { status: 401 }
    );
  }

  const parsed = await parseJsonBody<{ pin?: string }>(req);
  if (!parsed.ok) return parsed.response;

  const pin = typeof parsed.data.pin === "string" ? parsed.data.pin.trim() : "";
  if (pin.length < 4 || pin.length > 64) {
    return NextResponse.json({ valid: false, code: "INVALID_PIN" }, { status: 403 });
  }

  try {
    const service = getHouseholdService();
    const synced = await service.getPolicyByDeviceToken(token);
    if (!synced) {
      return NextResponse.json(
        { error: "Unknown device token.", code: "UNKNOWN_DEVICE_TOKEN" },
        { status: 401 }
      );
    }

    const pinLimited = enforceGuardianPinRateLimit(synced.deviceId);
    if (pinLimited) return pinLimited;

    const checked = await service.verifyDevicePinByToken(token, pin);
    if (!checked || !checked.valid) {
      return NextResponse.json({ valid: false, code: "GUARDIAN_PIN_REQUIRED" }, { status: 403 });
    }
    return NextResponse.json({ valid: true }, { status: 200 });
  } catch (err) {
    return errorToResponse(err, "Failed to verify Guardian PIN.", 500);
  }
}
