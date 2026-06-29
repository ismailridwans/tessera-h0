import { NextRequest, NextResponse } from "next/server";
import { releaseExpiredHolds } from "@/db/reservations";
import { releaseExpiredSeats } from "@/db/seats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Scheduled by vercel.json every minute (production only). Returns expired,
 * unconfirmed holds' units back to their shards. Protected by CRON_SECRET so it
 * can't be triggered by the public.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "cron secret not configured" }, { status: 500 });
  }
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const released = await releaseExpiredHolds(500);
    const seatsReleased = await releaseExpiredSeats();
    return NextResponse.json({ ok: true, released, seatsReleased });
  } catch (err) {
    console.error("expire-holds failed:", err);
    return NextResponse.json({ ok: false, error: "cron failed" }, { status: 500 });
  }
}
