import { NextResponse } from "next/server";
import { listSkus } from "@/lib/catalog";
import { getDefaultTenantId } from "@/lib/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Catalog for the first-party storefront: the demo tenant's SKUs with live stock. */
export async function GET() {
  try {
    const tenantId = await getDefaultTenantId();
    const skus = await listSkus(tenantId);
    return NextResponse.json({ skus });
  } catch (err) {
    console.error("catalog failed:", err);
    return NextResponse.json({ error: "catalog failed" }, { status: 500 });
  }
}
