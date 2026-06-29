import { NextResponse } from "next/server";
import { createReservation, confirmReservation, SoldOut } from "@/lib/reservation-service";
import { getDefaultTenantId } from "@/lib/tenant";
import { getStock } from "@/db/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/demo/race  { skuId, regions?: [a, b] }
 * Fires two buyers from two regions at the SAME unit, simultaneously, server-side.
 * Exactly one can win — this is the headline proof of DSQL strong consistency.
 * Returns each contestant's outcome so the UI can show the photo finish.
 */
export async function POST(req: Request) {
  let body: { skuId?: string; regions?: [string, string] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  if (!body.skuId) return NextResponse.json({ error: "skuId is required" }, { status: 400 });

  const [regionA, regionB] = body.regions ?? ["us-east-1", "us-west-2"];
  const tenantId = await getDefaultTenantId();
  const startStock = (await getStock(body.skuId)).unitsRemaining;

  const contestant = async (region: string) => {
    const userId = `race-${region}-${Math.random().toString(36).slice(2, 8)}`;
    const idempotencyKey = `race-${region}-${Math.random().toString(36).slice(2)}`;
    try {
      const hold = await createReservation({ tenantId, skuId: body.skuId!, userId, idempotencyKey, region });
      const order = await confirmReservation({ tenantId, holdId: hold.holdId });
      return { region, result: "won" as const, orderId: order.orderId };
    } catch (err) {
      if (err instanceof SoldOut) return { region, result: "sold_out" as const };
      return { region, result: "error" as const, error: (err as Error).message };
    }
  };

  // Launch both at once — this is the race.
  const [a, b] = await Promise.all([contestant(regionA), contestant(regionB)]);
  const winners = [a, b].filter((r) => r.result === "won").length;

  return NextResponse.json({
    object: "race",
    startStock,
    contestants: [a, b],
    winners,
    // A violation is only if we sold MORE than existed at the start.
    integrity: winners > startStock ? "VIOLATION" : "ok",
  });
}
