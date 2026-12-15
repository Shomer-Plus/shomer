import { NextResponse } from "next/server";

/**
 * Lightweight Render Keep-Alive endpoint.
 * Intentionally does NOT query PostgreSQL so Neon Free Tier can scale to zero
 * when idle (staying well within 100 CU-hours/month) while Render stays warm 24/7.
 * Use GET /api/health when a full database connectivity check is needed.
 */
export function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: "shomer-web",
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
