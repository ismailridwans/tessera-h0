import { NextResponse } from "next/server";
import { pool } from "@/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Liveness + DB readiness probe. */
export async function GET() {
  const startedAt = Date.now();
  const url = process.env.DATABASE_URL ?? "";
  const database = url.startsWith("pglite") ? "pglite" : url ? "postgres" : "aurora-dsql";
  try {
    await pool.query("SELECT 1");
    return NextResponse.json({
      status: "ok",
      database,
      region: process.env.AWS_REGION ?? process.env.NEXT_PUBLIC_REGION_LABEL ?? null,
      latencyMs: Date.now() - startedAt,
    });
  } catch (err) {
    return NextResponse.json(
      { status: "degraded", error: (err as Error).message, latencyMs: Date.now() - startedAt },
      { status: 503 },
    );
  }
}
