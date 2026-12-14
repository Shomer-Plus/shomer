import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getHouseholdService } from "@/lib/server/household-service";
import { enforceRateLimit, errorToResponse } from "@/lib/server/http-utils";
import { generateAndroidPolicyJson } from "@/lib/ios-profile-builder";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || id.includes("\0")) {
    return NextResponse.json(
      { error: "Invalid device ID.", code: "INVALID_DEVICE_ID" },
      { status: 400 }
    );
  }

  const rateLimited = enforceRateLimit(req, "android-policy", 20, 60_000, id);
  if (rateLimited) return rateLimited;

  try {
    const device = await getHouseholdService().getDevice(session.familyId, id);
    if (!device) {
      return NextResponse.json(
        { error: "Device not found.", code: "DEVICE_NOT_FOUND" },
        { status: 404 }
      );
    }

    const json = generateAndroidPolicyJson({
      selectedAppIds: device.policy.allowedAppIds,
      hideAppStore: device.policy.hideAppStore,
      blockGoogleImagesAndYoutube: device.policy.blockGoogleImages,
      blockWhatsAppChannels: device.policy.blockWhatsAppChannels,
      lockProfileRemoval: device.policy.lockMode !== "unlocked",
      guardianPin: "",
    });

    return new NextResponse(json, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="shomer-${device.id}-android.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return errorToResponse(err, "Failed to generate Android policy.", 500);
  }
}
