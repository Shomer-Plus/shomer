import { NextResponse } from "next/server";
import { enforceRateLimit, errorToResponse, parseJsonBody } from "@/lib/server/http-utils";
import {
  attachOperatorCookie,
  clearOperatorCookie,
  getCurrentOperator,
} from "@/lib/server/operator-cookie";
import { getResellerService } from "@/lib/server/reseller-service";

function noStoreJson(data: unknown, status = 200): NextResponse {
  const res = NextResponse.json(data, { status });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function GET() {
  try {
    const operator = await getCurrentOperator();
    return noStoreJson({ authenticated: Boolean(operator), operator });
  } catch (err) {
    return errorToResponse(err, "Failed to verify reseller session.", 500);
  }
}

export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "reseller-auth", 20, 15 * 60 * 1000);
  if (limited) return limited;

  const parsed = await parseJsonBody<Record<string, unknown>>(req);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const action = typeof body.action === "string" ? body.action : "";

  if (action === "logout") {
    return clearOperatorCookie(noStoreJson({ ok: true }));
  }

  try {
    const svc = getResellerService();

    if (action === "register") {
      const { reseller, operator } = await svc.registerReseller({
        name: typeof body.name === "string" ? body.name : "",
        slug: typeof body.slug === "string" ? body.slug : undefined,
        contactEmail: typeof body.contactEmail === "string" ? body.contactEmail : "",
        adminEmail: typeof body.adminEmail === "string" ? body.adminEmail : "",
        adminPassword: typeof body.adminPassword === "string" ? body.adminPassword : "",
        // Never trust client-supplied seatQuota on public self-registration
        seatQuota: 10,
      });
      return attachOperatorCookie(noStoreJson({ ok: true, reseller, operator }, 201), operator.id);
    }

    if (action === "login") {
      const email = typeof body.email === "string" ? body.email : "";
      const password = typeof body.password === "string" ? body.password : "";
      const operator = await svc.loginOperator(email, password);
      if (!operator) {
        return noStoreJson(
          { error: "Invalid email or password.", code: "INVALID_CREDENTIALS" },
          401
        );
      }
      return attachOperatorCookie(noStoreJson({ ok: true, operator }), operator.id);
    }

    return noStoreJson({ error: "Unsupported action.", code: "INVALID_ACTION" }, 400);
  } catch (err) {
    return errorToResponse(err, "Reseller authentication failed.", 500);
  }
}
