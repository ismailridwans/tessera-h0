import { NextRequest, NextResponse } from "next/server";
import { confirmReservation, PaymentDeclinedError } from "@/lib/reservation-service";
import { getDefaultTenantId } from "@/lib/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: { holdId?: string; paymentToken?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }

  if (!body.holdId) {
    return NextResponse.json({ error: "holdId is required" }, { status: 400 });
  }

  try {
    const tenantId = await getDefaultTenantId();
    const result = await confirmReservation({
      tenantId,
      holdId: body.holdId,
      paymentToken: body.paymentToken,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof PaymentDeclinedError) {
      return NextResponse.json({ ok: false, error: "payment declined" }, { status: 402 });
    }
    console.error("confirm failed:", err);
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 409 });
  }
}
