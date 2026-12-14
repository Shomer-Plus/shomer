import { NextResponse } from "next/server";
import { DEFAULT_WHATSAPP_CHANNEL_SELECTORS } from "@/lib/domain/android-provisioning";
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
  const res = NextResponse.json({
    ...synced,
    channelGuardSelectors: DEFAULT_WHATSAPP_CHANNEL_SELECTORS,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
