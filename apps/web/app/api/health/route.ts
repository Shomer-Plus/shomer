import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { checkStorageHealth } from "@/lib/server/household-service";

export async function GET() {
  const exePath = path.join(process.cwd(), "public", "downloads", "ShomerSetup.exe");
  let installerBytes = 0;
  try {
    installerBytes = fs.statSync(exePath).size;
  } catch {
    installerBytes = 0;
  }

  const dbHealth = await checkStorageHealth();
  const database = dbHealth.database;

  const status = dbHealth.connected ? "ok" : "degraded";
  return NextResponse.json(
    {
      status,
      service: "shomer-web",
      version: "1.0.0",
      database,
      dbConnected: dbHealth.connected,
      ...(dbHealth.latencyMs !== undefined ? { dbLatencyMs: dbHealth.latencyMs } : {}),
      ...(dbHealth.error ? { dbError: "Database unavailable" } : {}),
      installerReady: installerBytes > 0,
      installerBytes,
      timestamp: new Date().toISOString(),
    },
    { status: dbHealth.connected ? 200 : 503 }
  );
}
