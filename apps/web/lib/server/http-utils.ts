import { NextResponse } from "next/server";
import { ServiceError } from "./household-types";
import { checkRateLimit, getClientIp } from "./rate-limit";

export async function parseJsonBody<T extends Record<string, unknown>>(
  req: Request
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  try {
    const raw = await req.json();
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body must be a JSON object.", code: "INVALID_JSON" },
          { status: 400 }
        ),
      };
    }
    return { ok: true, data: raw as T };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Malformed JSON body.", code: "INVALID_JSON" },
        { status: 400 }
      ),
    };
  }
}

export async function parseOptionalJsonBody<T extends Record<string, unknown>>(
  req: Request
): Promise<{ ok: true; data: Partial<T> } | { ok: false; response: NextResponse }> {
  const text = await req.text();
  if (!text.trim()) {
    return { ok: true, data: {} };
  }
  try {
    const raw = JSON.parse(text);
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body must be a JSON object.", code: "INVALID_JSON" },
          { status: 400 }
        ),
      };
    }
    return { ok: true, data: raw as Partial<T> };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Malformed JSON body.", code: "INVALID_JSON" },
        { status: 400 }
      ),
    };
  }
}

export function enforceRateLimit(
  req: Request,
  bucketName: string,
  limit: number,
  windowMs: number,
  extraKey?: string
): NextResponse | null {
  const ip = getClientIp(req);
  const key = extraKey ? `${bucketName}:${ip}:${extraKey}` : `${bucketName}:${ip}`;
  const result = checkRateLimit(key, { limit, windowMs });
  if (!result.allowed) {
    return NextResponse.json(
      {
        error: "Too many requests. Please try again later.",
        code: "RATE_LIMITED",
        retryAfterSeconds: result.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(result.retryAfterSeconds),
        },
      }
    );
  }
  return null;
}

export function errorToResponse(
  err: unknown,
  fallbackMessage: string,
  fallbackStatus: number = 400
): NextResponse {
  if (err instanceof ServiceError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        ...(err.details ?? {}),
      },
      { status: err.status }
    );
  }
  const message = err instanceof Error ? err.message : fallbackMessage;
  return NextResponse.json(
    { error: message, code: "REQUEST_FAILED" },
    { status: fallbackStatus }
  );
}
