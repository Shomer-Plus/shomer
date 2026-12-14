import crypto from "node:crypto";

export interface SessionPayload {
  familyId: string;
  email: string;
  sessionId?: string;
}

interface SignedPayload extends SessionPayload {
  exp: number;
}

export const SESSION_COOKIE_NAME = "shomer_session";

export function getSessionSecret(): string {
  const envSecret = process.env.SHOMER_SESSION_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SHOMER_SESSION_SECRET (min 16 chars) must be set in production.");
  }
  return "shomer-local-dev-secret-only-not-for-prod";
}

function sign(encodedBody: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(encodedBody)
    .digest("base64url");
}

export function createSessionToken(
  payload: SessionPayload,
  secret: string = getSessionSecret(),
  ttlSeconds: number = 60 * 60 * 24 * 14
): string {
  const signed: SignedPayload = {
    familyId: payload.familyId,
    email: payload.email,
    ...(payload.sessionId ? { sessionId: payload.sessionId } : {}),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(signed), "utf8").toString("base64url");
  const signature = sign(body, secret);
  return `${body}.${signature}`;
}

export function verifySessionToken(
  token: string,
  secret: string = getSessionSecret()
): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expected = sign(body, secret);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SignedPayload;
    if (!parsed.familyId || !parsed.email || typeof parsed.exp !== "number") {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed.sessionId
      ? { familyId: parsed.familyId, email: parsed.email, sessionId: parsed.sessionId }
      : { familyId: parsed.familyId, email: parsed.email };
  } catch {
    return null;
  }
}
