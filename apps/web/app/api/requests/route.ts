import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getHouseholdService } from "@/lib/server/household-service";
import {
  enforceGuardianPinRateLimit,
  enforceRateLimit,
  errorToResponse,
  parseJsonBody,
} from "@/lib/server/http-utils";

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }
  const rateLimited = enforceRateLimit(req, "requests-resolve", 20, 60_000, session.familyId);
  if (rateLimited) return rateLimited;

  const parsed = await parseJsonBody<{
    requestId?: string;
    decision?: "approved" | "denied";
    guardianPin?: string;
  }>(req);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  if (
    typeof body.requestId !== "string" ||
    !body.requestId.trim() ||
    (body.decision !== "approved" && body.decision !== "denied")
  ) {
    return NextResponse.json(
      { error: "Invalid request payload.", code: "INVALID_PAYLOAD" },
      { status: 400 }
    );
  }
  if (typeof body.guardianPin === "string" && body.guardianPin.trim().length > 0) {
    const pinLimited = enforceGuardianPinRateLimit(`family:${session.familyId}`);
    if (pinLimited) return pinLimited;
  }
  try {
    const resolved = await getHouseholdService().resolveUnlockRequest(
      session.familyId,
      body.requestId,
      body.decision,
      typeof body.guardianPin === "string" ? body.guardianPin : undefined
    );
    return NextResponse.json({ request: resolved });
  } catch (err) {
    return errorToResponse(err, "Failed to resolve request.", 403);
  }
}
