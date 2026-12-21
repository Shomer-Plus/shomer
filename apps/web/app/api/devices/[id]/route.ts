import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getHouseholdService, type PolicyPatch } from "@/lib/server/household-service";
import {
  enforceGuardianPinRateLimit,
  enforceRateLimit,
  errorToResponse,
  parseJsonBody,
  parseOptionalJsonBody,
} from "@/lib/server/http-utils";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }
  const { id } = await context.params;
  const rateLimited = enforceRateLimit(req, "device-patch", 20, 60_000, id);
  if (rateLimited) return rateLimited;

  const parsed = await parseJsonBody<{ patch?: PolicyPatch; guardianPin?: string }>(req);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const guardianPin =
    typeof body.guardianPin === "string"
      ? body.guardianPin
      : (req.headers.get("x-guardian-pin") ?? undefined);
  if (guardianPin !== undefined && guardianPin.trim().length > 0) {
    const pinLimited = enforceGuardianPinRateLimit(id);
    if (pinLimited) return pinLimited;
  }

  try {
    const device = await getHouseholdService().updateDevicePolicy(
      session.familyId,
      id,
      body.patch ?? {},
      guardianPin
    );
    return NextResponse.json({ device });
  } catch (err) {
    return errorToResponse(err, "Failed to update policy.", 403);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }
  const { id } = await context.params;
  const rateLimited = enforceRateLimit(req, "device-delete", 20, 60_000, id);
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
    const deleted = await getHouseholdService().deleteDevice(session.familyId, id, guardianPin);
    return NextResponse.json({ deleted });
  } catch (err) {
    return errorToResponse(err, "Failed to delete device.", 403);
  }
}
