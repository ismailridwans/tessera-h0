import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/api";
import { listOrders } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/v1/orders — recent confirmed orders for this tenant. */
export async function GET(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;
  const { searchParams } = new URL(req.url);
  const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") ?? 50)));
  return NextResponse.json({ object: "list", data: await listOrders(ctx.auth.tenantId, limit) });
}
