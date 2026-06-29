import { NextResponse } from "next/server";
import { getSeatMap } from "@/db/seats";
import { getDefaultTenantId } from "@/lib/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** First-party seat map for the demo tenant. */
export async function GET() {
  try {
    const tenantId = await getDefaultTenantId();
    return NextResponse.json(await getSeatMap(tenantId));
  } catch (err) {
    console.error("seat map failed:", err);
    return NextResponse.json({ skuName: null, seats: [] }, { status: 200 });
  }
}
