import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/api";
import { listSkus, createSku } from "@/lib/catalog";
import { CreateSkuSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/v1/skus — list this tenant's SKUs with live stock. */
export async function GET(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;
  return NextResponse.json({ object: "list", data: await listSkus(ctx.auth.tenantId) });
}

/** POST /api/v1/skus — create a SKU and its sharded inventory. */
export async function POST(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;

  let body;
  try {
    body = CreateSkuSchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json({ error: "invalid input", details: err }, { status: 400 });
  }

  try {
    const sku = await createSku({
      tenantId: ctx.auth.tenantId,
      eventId: body.eventId,
      name: body.name,
      priceCents: body.priceCents,
      shardCount: body.shardCount ?? 8,
      totalUnits: body.totalUnits,
    });
    return NextResponse.json({ object: "sku", ...sku }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
