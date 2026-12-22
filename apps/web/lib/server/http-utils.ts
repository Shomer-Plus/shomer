import { NextResponse } from "next/server";
import { ServiceError } from "./household-types";
import { checkRateLimit, getClientIp } from "./rate-limit";

const MAX_JSON_BODY_BYTES = 65_536;

async function readBoundedText(
  req: Request,
  maxBytes = MAX_JSON_BODY_BYTES
): Promise<{ ok: true; text: string } | { ok: false; response: NextResponse }> {
  const cl = req.headers.get("content-length");
  if (cl) {
    const declared = Number(cl);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body too large.", code: "PAYLOAD_TOO_LARGE" },
          { status: 413 }
        ),
      };
    }
  }
  const reader = req.body?.getReader();
  if (!reader) {
    const text = await req.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body too large.", code: "PAYLOAD_TOO_LARGE" },
          { status: 413 }
        ),
      };
    }
    return { ok: true, text };
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return {
          ok: false,
          response: NextResponse.json(
            { error: "Request body too large.", code: "PAYLOAD_TOO_LARGE" },
            { status: 413 }
          ),
        };
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder("utf-8").decode(merged) };
}

export async function parseJsonBody<T extends Record<string, unknown>>(
  req: Request
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  try {
    const read = await readBoundedText(req);
    if (!read.ok) return read;
    const raw = JSON.parse(read.text);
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
  const read = await readBoundedText(req);
  if (!read.ok) return read;
  if (!read.text.trim()) {
    return { ok: true, data: {} };
  }
  try {
    const raw = JSON.parse(read.text);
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

export function enforceGuardianPinRateLimit(deviceId: string): NextResponse | null {
  const result = checkRateLimit(`guardian-pin:${deviceId}`, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!result.allowed) {
    return NextResponse.json(
      {
        error: "Too many Guardian PIN attempts for this device. Please try again later.",
        code: "RATE_LIMITED",
        retryAfterSeconds: result.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(result.retryAfterSeconds) },
      }
    );
  }
  return null;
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
  return NextResponse.json(
    { error: fallbackMessage, code: "REQUEST_FAILED" },
    { status: fallbackStatus }
  );
}
