import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/api";
import { confirmReservation, PaymentDeclinedError, NotFoundError } from "@/lib/reservation-service";
import { ConfirmSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/v1/reservations/{holdId}/confirm
 * Body: { paymentToken? }  ("tok_fail" forces a decline)
 * Captures payment and converts the hold into a confirmed order.
 */
export async function POST(req: Request, { params }: { params: Promise<{ holdId: string }> }) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;

  const { holdId } = await params;
  let body;
  try {
    const json = await req.json().catch(() => ({}));
    body = ConfirmSchema.parse({ holdId, ...json });
  } catch (err) {
    return NextResponse.json({ error: "invalid input", details: err }, { status: 400 });
  }

  try {
    const result = await confirmReservation({
      tenantId: ctx.auth.tenantId,
      holdId: body.holdId,
      paymentToken: body.paymentToken,
    });
    return NextResponse.json({ object: "order", status: "confirmed", ...result });
  } catch (err) {
    if (err instanceof PaymentDeclinedError) {
      return NextResponse.json({ error: "payment declined" }, { status: 402 });
    }
    if (err instanceof NotFoundError) {
      return NextResponse.json({ error: "hold not found" }, { status: 404 });
    }
    return NextResponse.json({ error: (err as Error).message }, { status: 409 });
  }
}
