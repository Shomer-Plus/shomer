import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getHouseholdService } from "@/lib/server/household-service";
import { enforceRateLimit, errorToResponse } from "@/lib/server/http-utils";
import { generateLinuxSetupScript } from "@/lib/linux-script-builder";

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

  const rateLimited = enforceRateLimit(req, "linux-setup", 20, 60_000, id);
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

    const script = generateLinuxSetupScript({
      deviceId: device.id,
      deviceName: device.name,
      level: device.policy.level,
      customBlocklist: device.policy.customBlocklist ?? [],
    });

    return new NextResponse(script, {
      status: 200,
      headers: {
        "Content-Type": "text/x-shellscript; charset=utf-8",
        "Content-Disposition": 'attachment; filename="shomer-linux-setup.sh"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return errorToResponse(err, "Failed to generate Linux setup script.", 500);
  }
}
