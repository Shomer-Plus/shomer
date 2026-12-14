import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getHouseholdService } from "@/lib/server/household-service";
import { generateAndroidPolicyJson } from "@/lib/ios-profile-builder";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }
  const { id } = await context.params;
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
    },
  });
}
