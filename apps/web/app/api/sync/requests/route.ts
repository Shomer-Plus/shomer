import { NextResponse } from "next/server";
import { getHouseholdService } from "@/lib/server/household-service";
import { enforceRateLimit, errorToResponse, parseJsonBody } from "@/lib/server/http-utils";

export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "sync-unlock-request", 10, 10 * 60 * 1000);
  if (limited) return limited;

  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json(
      { error: "Missing Bearer device token.", code: "MISSING_TOKEN" },
      { status: 401 }
    );
  }
  const parsed = await parseJsonBody<{ reason?: string }>(req);
  if (!parsed.ok) return parsed.response;

  try {
    const request = await getHouseholdService().submitUnlockRequest(
      token,
      typeof parsed.data.reason === "string" ? parsed.data.reason : ""
    );
    return NextResponse.json({ request }, { status: 201 });
  } catch (err) {
    return errorToResponse(err, "Failed to submit request.", 400);
  }
}
