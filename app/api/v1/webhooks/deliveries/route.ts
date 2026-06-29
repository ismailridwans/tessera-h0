import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/api";
import { listWebhookDeliveries } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/v1/webhooks/deliveries — recent webhook delivery attempts. */
export async function GET(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;
  return NextResponse.json({ object: "list", data: await listWebhookDeliveries(ctx.auth.tenantId) });
}
