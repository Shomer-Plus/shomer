import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { OperatorPrincipal } from "@/lib/domain/tenant-auth";
import { getResellerService } from "./reseller-service";
import { getSessionSecret } from "./session";

export const OPERATOR_COOKIE_NAME = "shomer_operator_session";

interface SignedOperatorToken {
  operatorId: string;
  exp: number;
}

function sign(body: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(body).digest("base64url");
}

function shouldUseSecureCookie(): boolean {
  if (process.env.SHOMER_COOKIE_SECURE === "false") return false;
  if (process.env.SHOMER_COOKIE_SECURE === "true") return true;
  return process.env.NODE_ENV === "production";
}

export function createOperatorToken(
  operatorId: string,
  ttlSeconds: number = 60 * 60 * 24 * 7
): string {
  const payload: SignedOperatorToken = {
    operatorId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${sign(body, getSessionSecret())}`;
}

export function verifyOperatorToken(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expected = sign(body, getSessionSecret());
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SignedOperatorToken;
    if (!parsed.operatorId || typeof parsed.exp !== "number") return null;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return parsed.operatorId;
  } catch {
    return null;
  }
}

export async function getCurrentOperator(): Promise<OperatorPrincipal | null> {
  const store = await cookies();
  const token = store.get(OPERATOR_COOKIE_NAME)?.value;
  if (!token) return null;
  const operatorId = verifyOperatorToken(token);
  if (!operatorId) return null;
  return getResellerService().getOperatorById(operatorId);
}

export function attachOperatorCookie(res: NextResponse, operatorId: string): NextResponse {
  res.cookies.set(OPERATOR_COOKIE_NAME, createOperatorToken(operatorId), {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}

export function clearOperatorCookie(res: NextResponse): NextResponse {
  res.cookies.set(OPERATOR_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    maxAge: 0,
  });
  return res;
}
