import { NextResponse } from "next/server";
import { signMobileConfigIfConfigured } from "@/lib/server/apple-profile-signer";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getHouseholdService } from "@/lib/server/household-service";
import {
  enforceGuardianPinRateLimit,
  enforceRateLimit,
  errorToResponse,
} from "@/lib/server/http-utils";
import {
  generateMacOsMobileConfig,
  slugifyDeviceName,
} from "@/lib/macos-profile-builder";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  if (!id || id.includes("\0")) {
    return NextResponse.json(
      { error: "Invalid device ID.", code: "INVALID_DEVICE_ID" },
      { status: 400 }
    );
  }

  const rateLimited = enforceRateLimit(req, "macos-profile", 20, 60_000, id);
  if (rateLimited) return rateLimited;

  try {
    const service = getHouseholdService();
    const device = await service.getDevice(session.familyId, id);
    if (!device) {
      return NextResponse.json(
        { error: "Device not found.", code: "DEVICE_NOT_FOUND" },
        { status: 404 }
      );
    }

    const url = new URL(req.url);
    const rawPin =
      url.searchParams.get("pin") ?? req.headers.get("x-guardian-pin") ?? "";
    const pin = rawPin.trim();

    if (device.policy.lockMode === "guardian_pin" && device.policy.hasGuardianPin && pin.length === 0) {
      return NextResponse.json(
        { error: "Guardian PIN is required to download a profile for a PIN-locked device.", code: "GUARDIAN_PIN_REQUIRED" },
        { status: 403 }
      );
    }
    if (pin.length > 0 && device.policy.hasGuardianPin) {
      const pinLimited = enforceGuardianPinRateLimit(id);
      if (pinLimited) return pinLimited;
      const valid = await service.verifyDevicePin(session.familyId, id, pin);
      if (!valid) {
        return NextResponse.json(
          { error: "Invalid Guardian PIN.", code: "GUARDIAN_PIN_REQUIRED" },
          { status: 403 }
        );
      }
    }

    const dohToken = device.id;
    const dohOrigin =
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      (url.protocol === "https:" ? url.origin : undefined);

    const xml = generateMacOsMobileConfig({
      deviceId: device.id,
      deviceName: device.name,
      level: device.policy.level,
      blockGoogleImages: device.policy.blockGoogleImages,
      customBlocklist: device.policy.customBlocklist ?? [],
      customAllowlist: device.policy.customAllowlist ?? [],
      lockProfileRemoval: device.policy.lockMode !== "unlocked" && pin.length >= 4,
      guardianPin: pin,
      dohToken,
      dohOrigin,
      supervisedMode: url.searchParams.get("supervised") === "true",
    });

    const slug = slugifyDeviceName(device.name, device.id);
    const { payload, signed } = signMobileConfigIfConfigured(xml);

    return new NextResponse(new Uint8Array(payload), {
      status: 200,
      headers: {
        "Content-Type": "application/x-apple-aspen-config",
        "Content-Disposition": `attachment; filename="shomer-macos-${slug}.mobileconfig"`,
        "Cache-Control": "no-store",
        "X-Shomer-Profile-Signed": signed ? "true" : "false",
      },
    });
  } catch (err) {
    return errorToResponse(err, "Failed to generate macOS profile.", 500);
  }
}
