import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { checkPostgresHealth } from "@/lib/server/db";

export async function GET() {
  const exePath = path.join(process.cwd(), "public", "downloads", "ShomerSetup.exe");
  let installerBytes = 0;
  try {
    installerBytes = fs.statSync(exePath).size;
  } catch {
    installerBytes = 0;
  }

  const usesPostgres = Boolean(process.env.DATABASE_URL?.trim());
  const database: "postgres" | "file" = usesPostgres ? "postgres" : "file";
  const dbHealth = usesPostgres ? await checkPostgresHealth() : { connected: true };

  const status = dbHealth.connected ? "ok" : "degraded";
  return NextResponse.json(
    {
      status,
      service: "shomer-web",
      version: "1.0.0",
      database,
      dbConnected: dbHealth.connected,
      ...(dbHealth.latencyMs !== undefined ? { dbLatencyMs: dbHealth.latencyMs } : {}),
      ...(dbHealth.error ? { dbError: dbHealth.error } : {}),
      installerReady: installerBytes > 0,
      installerBytes,
      timestamp: new Date().toISOString(),
    },
    { status: dbHealth.connected ? 200 : 503 }
  );
}
