import { NextResponse } from "next/server";
import { getRecentActivity } from "@/db/metrics";
import { getDefaultTenantId } from "@/lib/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** First-party live activity feed for the demo tenant's dashboard. */
export async function GET() {
  try {
    const tenantId = await getDefaultTenantId();
    const activity = await getRecentActivity(tenantId, 12);
    return NextResponse.json({ activity });
  } catch (err) {
    console.error("activity failed:", err);
    return NextResponse.json({ activity: [] }, { status: 500 });
  }
}
