import { NextResponse } from "next/server";
import { getHouseholdService } from "@/lib/server/household-service";
import { enforceRateLimit, errorToResponse, parseJsonBody } from "@/lib/server/http-utils";

export async function POST(req: Request) {
  const rateLimited = enforceRateLimit(req, "sync-pair", 15, 60_000);
  if (rateLimited) return rateLimited;

  const parsed = await parseJsonBody<{ code?: string }>(req);
  if (!parsed.ok) return parsed.response;

  const code = parsed.data.code;
  if (typeof code !== "string" || !code.trim()) {
    return NextResponse.json(
      { error: "Pairing code is required.", code: "PAIRING_CODE_REQUIRED" },
      { status: 400 }
    );
  }
  try {
    const result = await getHouseholdService().pairDevice(code);
    return NextResponse.json(result);
  } catch (err) {
    return errorToResponse(err, "Pairing failed.", 400);
  }
}
