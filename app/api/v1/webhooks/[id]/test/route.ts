import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/api";
import { testWebhook } from "@/lib/webhooks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/v1/webhooks/{id}/test — fire a sample signed event to one endpoint. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  try {
    const result = await testWebhook(ctx.auth.tenantId, id);
    return NextResponse.json({ object: "webhook_test", ...result });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
