import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getHouseholdService, type DevicePlatform } from "@/lib/server/household-service";
import { VALID_PLATFORMS } from "@/lib/server/household-types";
import { enforceRateLimit, errorToResponse, parseJsonBody } from "@/lib/server/http-utils";

const MAX_DEVICE_NAME_LENGTH = 64;
const MAX_DEVICES_PER_FAMILY = 25;

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }
  const devices = await getHouseholdService().listDevices(session.familyId);
  const res = NextResponse.json({ devices });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }
  const rateLimited = enforceRateLimit(req, "device-create", 15, 60_000, session.familyId);
  if (rateLimited) return rateLimited;

  const parsed = await parseJsonBody<{
    name?: string;
    platform?: string;
    pairImmediately?: boolean;
  }>(req);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const rawPlatform = body.platform ?? "ios";
  if (typeof rawPlatform !== "string" || !VALID_PLATFORMS.has(rawPlatform)) {
    return NextResponse.json(
      { error: "Unsupported device platform.", code: "INVALID_PLATFORM" },
      { status: 400 }
    );
  }
  const platform = rawPlatform as DevicePlatform;
  const deviceName =
    typeof body.name === "string" && body.name.trim().length > 0
      ? body.name.trim()
      : `${platform.toUpperCase()} Device`;
  if (deviceName.length > MAX_DEVICE_NAME_LENGTH) {
    return NextResponse.json(
      { error: "Device name must be 64 characters or fewer.", code: "DEVICE_NAME_TOO_LONG" },
      { status: 400 }
    );
  }

  try {
    const service = getHouseholdService();
    const existingDevices = await service.listDevices(session.familyId);
    if (existingDevices.length >= MAX_DEVICES_PER_FAMILY) {
      return NextResponse.json(
        { error: "Maximum number of devices reached for this account.", code: "DEVICE_LIMIT_REACHED" },
        { status: 403 }
      );
    }
    const pairing = await service.createPairingCode(session.familyId, deviceName, platform);

    if (body.pairImmediately) {
      const paired = await service.pairDevice(pairing.code);
      return NextResponse.json({ pairing, device: paired.device });
    }

    return NextResponse.json({ pairing });
  } catch (err) {
    return errorToResponse(err, "Failed to create device pairing.", 400);
  }
}
