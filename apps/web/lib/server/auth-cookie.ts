import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getHouseholdService } from "./household-service";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifySessionToken,
  type SessionPayload,
} from "./session";

export async function getCurrentSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  if (payload.sessionId) {
    const active = await getHouseholdService().validateSession(payload.sessionId);
    if (!active || active.familyId !== payload.familyId) {
      return null;
    }
  }
  return payload;
}

function shouldUseSecureCookie(): boolean {
  if (process.env.SHOMER_COOKIE_SECURE === "false") return false;
  if (process.env.SHOMER_COOKIE_SECURE === "true") return true;
  return process.env.NODE_ENV === "production";
}

export function attachSessionCookie(res: NextResponse, payload: SessionPayload): NextResponse {
  const token = createSessionToken(payload);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    maxAge: 0,
  });
  return res;
}
