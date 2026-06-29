import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/api";
import { getStock } from "@/db/metrics";
import { skuBelongsToTenant } from "@/db/reservations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/v1/inventory/{skuId} — live remaining stock (sum of shards). */
export async function GET(req: Request, { params }: { params: Promise<{ skuId: string }> }) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;

  const { skuId } = await params;
  if (!(await skuBelongsToTenant(skuId, ctx.auth.tenantId))) {
    return NextResponse.json({ error: "sku not found" }, { status: 404 });
  }
  const stock = await getStock(skuId);
  return NextResponse.json({ object: "inventory", skuId, ...stock });
}
