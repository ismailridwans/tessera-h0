import { NextRequest, NextResponse } from "next/server";
import { getStock } from "@/db/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ skuId: string }> },
) {
  const { skuId } = await params;
  try {
    const stock = await getStock(skuId);
    return NextResponse.json({ skuId, ...stock });
  } catch (err) {
    console.error("inventory lookup failed:", err);
    return NextResponse.json({ error: "lookup failed" }, { status: 500 });
  }
}
