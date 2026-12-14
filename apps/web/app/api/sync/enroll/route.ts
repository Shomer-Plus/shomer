import { NextResponse } from "next/server";
import { enforceRateLimit, errorToResponse, parseJsonBody } from "@/lib/server/http-utils";
import { getResellerService } from "@/lib/server/reseller-service";

export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "sync-enroll", 20, 10 * 60 * 1000);
  if (limited) return limited;

  const parsed = await parseJsonBody<Record<string, unknown>>(req);
  if (!parsed.ok) return parsed.response;

  const token = typeof parsed.data.token === "string" ? parsed.data.token : "";
  try {
    const enrolled = await getResellerService().enrollWithProvisioningToken(token);
    const res = NextResponse.json(enrolled, { status: 201 });
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (err) {
    return errorToResponse(err, "Device provisioning enrollment failed.", 400);
  }
}
