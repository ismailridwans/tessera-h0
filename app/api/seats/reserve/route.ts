import { NextRequest, NextResponse } from "next/server";
import { reserveSeat, SeatUnavailable } from "@/lib/seat-service";
import { getDefaultTenantId } from "@/lib/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: { seatId?: string; userId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  if (!body.seatId) return NextResponse.json({ error: "seatId is required" }, { status: 400 });

  try {
    const tenantId = await getDefaultTenantId();
    const userId = body.userId ?? `guest-${Math.random().toString(36).slice(2, 8)}`;
    const hold = await reserveSeat({ tenantId, seatId: body.seatId, userId });
    return NextResponse.json({ ok: true, ...hold });
  } catch (err) {
    if (err instanceof SeatUnavailable) {
      return NextResponse.json({ ok: false, taken: true }, { status: 409 });
    }
    console.error("seat reserve failed:", err);
    return NextResponse.json({ ok: false, error: "reservation failed" }, { status: 500 });
  }
}
