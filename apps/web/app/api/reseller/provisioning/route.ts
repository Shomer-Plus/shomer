import { NextResponse } from "next/server";
import type { ProtectionProfileId } from "@/lib/domain/protection-profiles";
import type { ProvisioningPlatform } from "@/lib/domain/provisioning";
import { errorToResponse, parseJsonBody } from "@/lib/server/http-utils";
import { getCurrentOperator } from "@/lib/server/operator-cookie";
import { getResellerService } from "@/lib/server/reseller-service";

function noStoreJson(data: unknown, status = 200): NextResponse {
  const res = NextResponse.json(data, { status });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function GET(req: Request) {
  try {
    const operator = await getCurrentOperator();
    if (!operator || !operator.resellerId) {
      return noStoreJson({ error: "Reseller authentication required." }, 401);
    }
    const url = new URL(req.url);
    const householdId = url.searchParams.get("householdId") ?? undefined;
    const sessions = await getResellerService().listProvisioningSessions(operator, householdId);
    return noStoreJson({ sessions });
  } catch (err) {
    return errorToResponse(err, "Failed to list provisioning sessions.", 500);
  }
}

export async function POST(req: Request) {
  try {
    const operator = await getCurrentOperator();
    if (!operator || !operator.resellerId) {
      return noStoreJson({ error: "Reseller authentication required." }, 401);
    }

    const parsed = await parseJsonBody<Record<string, unknown>>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const result = await getResellerService().createProvisioningSession(operator, {
      householdId: typeof body.householdId === "string" ? body.householdId : "",
      platform: (typeof body.platform === "string" ? body.platform : "") as ProvisioningPlatform,
      profilePreset:
        typeof body.profilePreset === "string"
          ? (body.profilePreset as ProtectionProfileId)
          : "kosher_business",
      deviceName: typeof body.deviceName === "string" ? body.deviceName : undefined,
      ttlMinutes: typeof body.ttlMinutes === "number" ? body.ttlMinutes : 30,
    });

    return noStoreJson(result, 201);
  } catch (err) {
    return errorToResponse(err, "Failed to create provisioning session.", 500);
  }
}
