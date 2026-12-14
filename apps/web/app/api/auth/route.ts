import { NextResponse } from "next/server";
import { attachSessionCookie, clearSessionCookie, getCurrentSession } from "@/lib/server/auth-cookie";
import {
  getHouseholdService,
  VALID_ACCOUNT_TYPES,
  type AccountType,
} from "@/lib/server/household-service";
import { enforceRateLimit, errorToResponse, parseJsonBody } from "@/lib/server/http-utils";
import { isDemoAccountEnabled } from "@/lib/server/policy-utils";

function isValidAccountType(value: unknown): value is AccountType {
  return typeof value === "string" && (VALID_ACCOUNT_TYPES as readonly string[]).includes(value);
}

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, family: null, devices: [], requests: [] });
  }
  const service = getHouseholdService();
  const family = await service.getFamilyById(session.familyId);
  if (!family) {
    return NextResponse.json({ authenticated: false, family: null, devices: [], requests: [] });
  }
  const [devices, requests] = await Promise.all([
    service.listDevices(family.id),
    service.listRequests(family.id),
  ]);
  return NextResponse.json({ authenticated: true, family, devices, requests });
}

export async function POST(req: Request) {
  const parsed = await parseJsonBody<{
    action?: "register" | "login" | "demo" | "logout" | "update_account_type";
    email?: string;
    password?: string;
    name?: string;
    accountType?: unknown;
  }>(req);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const service = getHouseholdService();

  if (body.action === "logout") {
    const current = await getCurrentSession();
    if (current?.sessionId) {
      await service.revokeSession(current.sessionId);
    }
    return clearSessionCookie(NextResponse.json({ ok: true }));
  }

  const rateLimited = enforceRateLimit(req, "auth", 20, 60_000);
  if (rateLimited) return rateLimited;

  try {
    if (body.action === "demo") {
      if (!isDemoAccountEnabled()) {
        return NextResponse.json(
          { error: "Demo account is disabled in this environment.", code: "DEMO_DISABLED" },
          { status: 403 }
        );
      }
      const { family } = await service.seedDemoFamily();
      const [devices, requests, session] = await Promise.all([
        service.listDevices(family.id),
        service.listRequests(family.id),
        service.createSession(family.id),
      ]);
      const res = NextResponse.json({ authenticated: true, family, devices, requests });
      return attachSessionCookie(res, {
        familyId: family.id,
        email: family.email,
        sessionId: session.id,
      });
    }

    if (body.action === "register") {
      let accountType: AccountType = "family";
      if (body.accountType !== undefined) {
        if (!isValidAccountType(body.accountType)) {
          return NextResponse.json(
            {
              error: "Invalid account type. Must be 'personal' or 'family'.",
              code: "INVALID_ACCOUNT_TYPE",
            },
            { status: 400 }
          );
        }
        accountType = body.accountType;
      }
      const family = await service.registerFamily(
        typeof body.email === "string" ? body.email : "",
        typeof body.password === "string" ? body.password : "",
        typeof body.name === "string" ? body.name : "",
        accountType
      );
      const session = await service.createSession(family.id);
      const res = NextResponse.json({ authenticated: true, family, devices: [], requests: [] });
      return attachSessionCookie(res, {
        familyId: family.id,
        email: family.email,
        sessionId: session.id,
      });
    }

    if (body.action === "update_account_type") {
      const session = await getCurrentSession();
      if (!session) {
        return NextResponse.json(
          { error: "Authentication required.", code: "UNAUTHORIZED" },
          { status: 401 }
        );
      }
      if (!isValidAccountType(body.accountType)) {
        return NextResponse.json(
          {
            error: "Invalid account type. Must be 'personal' or 'family'.",
            code: "INVALID_ACCOUNT_TYPE",
          },
          { status: 400 }
        );
      }
      const family = await service.updateAccountType(session.familyId, body.accountType);
      return NextResponse.json({ family });
    }

    if (body.action === "login") {
      const family = await service.loginFamily(
        typeof body.email === "string" ? body.email : "",
        typeof body.password === "string" ? body.password : ""
      );
      if (!family) {
        return NextResponse.json(
          { error: "Invalid email or password.", code: "INVALID_CREDENTIALS" },
          { status: 401 }
        );
      }
      const [devices, requests, session] = await Promise.all([
        service.listDevices(family.id),
        service.listRequests(family.id),
        service.createSession(family.id),
      ]);
      const res = NextResponse.json({ authenticated: true, family, devices, requests });
      return attachSessionCookie(res, {
        familyId: family.id,
        email: family.email,
        sessionId: session.id,
      });
    }

    return NextResponse.json(
      { error: "Unknown auth action.", code: "INVALID_ACTION" },
      { status: 400 }
    );
  } catch (err) {
    return errorToResponse(err, "Authentication failed.", 400);
  }
}
