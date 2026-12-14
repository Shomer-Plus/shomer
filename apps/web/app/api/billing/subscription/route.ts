import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { getBillingService } from "@/lib/server/billing-service";
import { errorToResponse } from "@/lib/server/http-utils";

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const subscription = await getBillingService().getOrCreateSubscription(
      "household",
      session.familyId
    );
    const res = NextResponse.json({ subscription });
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (err) {
    return errorToResponse(err, "Failed to load subscription status.", 500);
  }
}
