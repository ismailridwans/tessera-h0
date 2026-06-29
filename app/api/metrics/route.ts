import { NextResponse } from "next/server";
import { getIntegritySnapshot } from "@/db/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getIntegritySnapshot();
    return NextResponse.json(snapshot);
  } catch (err) {
    console.error("metrics failed:", err);
    return NextResponse.json({ error: "metrics failed" }, { status: 500 });
  }
}
