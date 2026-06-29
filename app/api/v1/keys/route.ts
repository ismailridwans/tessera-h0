import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/api";
import { listApiKeys, mintApiKey } from "@/lib/auth";
import { MintKeySchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/v1/keys — list this tenant's API keys (metadata only). */
export async function GET(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;
  return NextResponse.json({ object: "list", data: await listApiKeys(ctx.auth.tenantId) });
}

/** POST /api/v1/keys — mint a new key. The raw secret is returned ONCE. */
export async function POST(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;

  let body;
  try {
    const json = await req.json().catch(() => ({}));
    body = MintKeySchema.parse(json);
  } catch (err) {
    return NextResponse.json({ error: "invalid input", details: err }, { status: 400 });
  }
  const key = await mintApiKey(ctx.auth.tenantId, body.name);
  return NextResponse.json({ object: "api_key", ...key }, { status: 201 });
}
