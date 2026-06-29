import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/api";
import { revokeApiKey } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** DELETE /api/v1/keys/{keyId} — revoke a key. */
export async function DELETE(req: Request, { params }: { params: Promise<{ keyId: string }> }) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;
  const { keyId } = await params;
  const revoked = await revokeApiKey(ctx.auth.tenantId, keyId);
  if (!revoked) return NextResponse.json({ error: "key not found" }, { status: 404 });
  return NextResponse.json({ object: "api_key", id: keyId, revoked: true });
}
