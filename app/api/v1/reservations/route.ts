import { NextResponse } from "next/server";
import { requireTenant, regionOf } from "@/lib/api";
import { createReservation, SoldOut } from "@/lib/reservation-service";
import { ReserveSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/v1/reservations
 * Auth: Authorization: Bearer <api_key>
 * Body: { skuId, userId, idempotencyKey, qty? }
 * Creates a 2-minute hold on inventory. Idempotent on idempotencyKey.
 */
export async function POST(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;

  let body;
  try {
    body = ReserveSchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json({ error: "invalid input", details: err }, { status: 400 });
  }

  try {
    const result = await createReservation({
      tenantId: ctx.auth.tenantId,
      skuId: body.skuId,
      userId: body.userId,
      idempotencyKey: body.idempotencyKey,
      qty: body.qty,
      region: regionOf(req),
    });
    return NextResponse.json({ object: "reservation", status: "held", ...result }, { status: 201 });
  } catch (err) {
    if (err instanceof SoldOut) {
      return NextResponse.json({ object: "reservation", status: "sold_out" }, { status: 409 });
    }
    console.error("v1 reserve failed:", err);
    return NextResponse.json({ error: "reservation failed" }, { status: 500 });
  }
}
