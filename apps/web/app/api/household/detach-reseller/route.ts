import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/server/auth-cookie";
import { errorToResponse } from "@/lib/server/http-utils";
import { getResellerService } from "@/lib/server/reseller-service";

export async function POST() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const detached = await getResellerService().detachHouseholdFromReseller(session.familyId);
    const res = NextResponse.json({ ok: true, detached });
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (err) {
    return errorToResponse(err, "Failed to detach from reseller.", 500);
  }
}
