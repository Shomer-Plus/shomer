import { NextResponse } from "next/server";
import { getHouseholdService } from "@/lib/server/household-service";

export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json(
      { error: "Missing Bearer device token.", code: "MISSING_TOKEN" },
      { status: 401 }
    );
  }
  const synced = await getHouseholdService().getPolicyByDeviceToken(token);
  if (!synced) {
    return NextResponse.json(
      { error: "Unknown device token.", code: "UNKNOWN_DEVICE_TOKEN" },
      { status: 404 }
    );
  }
  return NextResponse.json(synced);
}
