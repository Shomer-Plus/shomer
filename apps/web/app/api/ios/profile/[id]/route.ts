import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getHouseholdService } from "@/lib/server/household-service";
import { generateIosMobileConfig } from "@/lib/ios-profile-builder";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }
  const { id } = await context.params;
  const service = getHouseholdService();
  const device = await service.getDevice(session.familyId, id);
  if (!device) {
    return NextResponse.json(
      { error: "Device not found.", code: "DEVICE_NOT_FOUND" },
      { status: 404 }
    );
  }

  const url = new URL(req.url);
  const rawPin = url.searchParams.get("pin") ?? req.headers.get("x-guardian-pin") ?? "";
  const pin = rawPin.trim();

  if (pin.length > 0 && device.policy.hasGuardianPin) {
    const valid = await service.verifyDevicePin(session.familyId, id, pin);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid Guardian PIN.", code: "GUARDIAN_PIN_REQUIRED" },
        { status: 403 }
      );
    }
  }

  const xml = generateIosMobileConfig({
    selectedAppIds: device.policy.allowedAppIds,
    hideAppStore: device.policy.hideAppStore,
    blockGoogleImagesAndYoutube: device.policy.blockGoogleImages,
    blockWhatsAppChannels: device.policy.blockWhatsAppChannels,
    lockProfileRemoval: device.policy.lockMode !== "unlocked" && pin.length >= 4,
    guardianPin: pin,
  });

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/x-apple-aspen-config",
      "Content-Disposition": `attachment; filename="shomer-${device.id}.mobileconfig"`,
    },
  });
}
