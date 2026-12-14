import { NextResponse } from "next/server";
import type { AccountType } from "@/lib/server/household-types";
import { errorToResponse, parseJsonBody } from "@/lib/server/http-utils";
import { getCurrentOperator } from "@/lib/server/operator-cookie";
import { getResellerService } from "@/lib/server/reseller-service";

function noStoreJson(data: unknown, status = 200): NextResponse {
  const res = NextResponse.json(data, { status });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function GET() {
  try {
    const operator = await getCurrentOperator();
    if (!operator || !operator.resellerId) {
      return noStoreJson({ error: "Reseller authentication required." }, 401);
    }
    const summary = await getResellerService().getResellerSummary(operator, operator.resellerId);
    return noStoreJson(summary);
  } catch (err) {
    return errorToResponse(err, "Failed to load reseller households.", 500);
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

    const household = await getResellerService().createManagedHousehold(operator, {
      email: typeof body.email === "string" ? body.email : "",
      password: typeof body.password === "string" ? body.password : "",
      name: typeof body.name === "string" ? body.name : "",
      accountType:
        body.accountType === "personal" || body.accountType === "family"
          ? (body.accountType as AccountType)
          : "personal",
    });

    return noStoreJson({ household }, 201);
  } catch (err) {
    return errorToResponse(err, "Failed to create managed household.", 500);
  }
}
