import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getHouseholdService } from "@/lib/server/household-service";
import {
  enforceGuardianPinRateLimit,
  enforceRateLimit,
  errorToResponse,
  parseOptionalJsonBody,
} from "@/lib/server/http-utils";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }
  const { id } = await context.params;
  const rateLimited = enforceRateLimit(req, "device-pair-code", 20, 60_000, id);
  if (rateLimited) return rateLimited;

  const parsed = await parseOptionalJsonBody<{ guardianPin?: string }>(req);
  if (!parsed.ok) return parsed.response;

  const url = new URL(req.url);
  const guardianPin =
    typeof parsed.data.guardianPin === "string"
      ? parsed.data.guardianPin
      : (req.headers.get("x-guardian-pin") ?? url.searchParams.get("pin") ?? undefined);
  if (guardianPin !== undefined && guardianPin.trim().length > 0) {
    const pinLimited = enforceGuardianPinRateLimit(id);
    if (pinLimited) return pinLimited;
  }

  try {
    const pairing = await getHouseholdService().createPairingCodeForDevice(
      session.familyId,
      id,
      guardianPin
    );
    return NextResponse.json({ pairing });
  } catch (err) {
    return errorToResponse(err, "Failed to generate pairing code.", 404);
  }
}
