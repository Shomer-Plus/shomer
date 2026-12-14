import { NextResponse } from "next/server";
import { getHouseholdService, type DevicePlatform } from "@/lib/server/household-service";
import { VALID_PLATFORMS } from "@/lib/server/household-types";
import { enforceRateLimit, errorToResponse, parseJsonBody } from "@/lib/server/http-utils";
import { isDemoAccountEnabled } from "@/lib/server/policy-utils";

export async function POST(req: Request) {
  const rateLimited = enforceRateLimit(req, "sync-login-pair", 15, 60_000);
  if (rateLimited) return rateLimited;

  const parsed = await parseJsonBody<{
    email?: string;
    password?: string;
    deviceName?: string;
    platform?: string;
  }>(req);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const rawPlatform = body.platform ?? "windows";
  if (typeof rawPlatform !== "string" || !VALID_PLATFORMS.has(rawPlatform)) {
    return NextResponse.json(
      { error: "Unsupported device platform.", code: "INVALID_PLATFORM" },
      { status: 400 }
    );
  }
  const platform = rawPlatform as DevicePlatform;

  try {
    const service = getHouseholdService();
    const normalizedEmail = (typeof body.email === "string" ? body.email : "").trim().toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";

    let family = await service.loginFamily(normalizedEmail, password);
    if (!family && normalizedEmail === "demo@shomer.app" && isDemoAccountEnabled()) {
      await service.seedDemoFamily();
      family = await service.loginFamily(normalizedEmail, password);
    }
    if (!family) {
      return NextResponse.json(
        { error: "Invalid email or password.", code: "INVALID_CREDENTIALS" },
        { status: 401 }
      );
    }

    const defaultName = platform === "windows" ? "Windows PC" : `${platform.toUpperCase()} Device`;
    const deviceName =
      typeof body.deviceName === "string" && body.deviceName.trim().length > 0
        ? body.deviceName.trim()
        : defaultName;

    const pairing = await service.createPairingCode(family.id, deviceName, platform);
    const paired = await service.pairDevice(pairing.code);

    return NextResponse.json({
      familyName: family.name,
      device: paired.device,
      deviceToken: paired.deviceToken,
    });
  } catch (err) {
    return errorToResponse(err, "Login pairing failed.", 400);
  }
}
