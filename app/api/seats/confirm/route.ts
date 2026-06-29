import { NextRequest, NextResponse } from "next/server";
import { confirmSeat, SeatUnavailable } from "@/lib/seat-service";
import { PaymentDeclinedError } from "@/lib/reservation-service";
import { getDefaultTenantId } from "@/lib/tenant";
import { regionOf } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: { seatId?: string; holdId?: string; paymentToken?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  if (!body.seatId || !body.holdId) {
    return NextResponse.json({ error: "seatId and holdId are required" }, { status: 400 });
  }

  try {
    const tenantId = await getDefaultTenantId();
    const result = await confirmSeat({
      tenantId,
      seatId: body.seatId,
      holdId: body.holdId,
      paymentToken: body.paymentToken,
      region: regionOf(req),
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof PaymentDeclinedError) {
      return NextResponse.json({ ok: false, error: "payment declined" }, { status: 402 });
    }
    if (err instanceof SeatUnavailable) {
      return NextResponse.json({ ok: false, taken: true }, { status: 409 });
    }
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 409 });
  }
}
