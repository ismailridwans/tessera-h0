import { NextResponse } from "next/server";
import { runMigrations } from "@/db/migrate";
import { runSeed } from "@/db/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * One-time database bootstrap for a fresh deployment.
 *
 * Runs the schema migration + demo seed from INSIDE a Vercel function, where
 * Vercel OIDC → IAM auth to Aurora DSQL works automatically — so you never need
 * local AWS credentials to initialize a Marketplace ("Vercel-managed") DSQL.
 *
 * Protected by CRON_SECRET. Call once after connecting DSQL:
 *   curl -X POST https://<app>.vercel.app/api/admin/setup \
 *     -H "authorization: Bearer $CRON_SECRET"
 * The response returns the freshly minted API key (shown once). Safe to delete
 * this route after setup if you prefer.
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 500 });
  }
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const migrationsApplied = await runMigrations();
    const { tenantId, apiKey } = await runSeed();
    return NextResponse.json({
      ok: true,
      migrationsApplied,
      tenantId,
      apiKey,
      note: "Paste apiKey into the Devpost Testing Instructions field. You can delete this route now.",
    });
  } catch (err) {
    console.error("admin/setup failed:", err);
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
