import { NextRequest, NextResponse } from "next/server";
import { createReservation, SoldOut } from "@/lib/reservation-service";
import { getDefaultTenantId } from "@/lib/tenant";
import { regionOf } from "@/lib/api";

// pg + the DSQL connector need the Node.js runtime (not Edge).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** First-party storefront reserve — acts as the demo tenant, no API key needed. */
export async function POST(req: NextRequest) {
  let body: { skuId?: string; userId?: string; idempotencyKey?: string; qty?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }

  const { skuId, userId, idempotencyKey, qty } = body;
  if (!skuId || !userId || !idempotencyKey) {
    return NextResponse.json(
      { error: "skuId, userId and idempotencyKey are required" },
      { status: 400 },
    );
  }

  try {
    const tenantId = await getDefaultTenantId();
    const result = await createReservation({
      tenantId,
      skuId,
      userId,
      idempotencyKey,
      qty,
      region: regionOf(req),
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof SoldOut) {
      return NextResponse.json({ ok: false, soldOut: true }, { status: 409 });
    }
    console.error("reserve failed:", err);
    return NextResponse.json({ ok: false, error: "reservation failed" }, { status: 500 });
  }
}
