import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { requireTenant } from "@/lib/api";
import { listWebhooks, createWebhook } from "@/lib/catalog";
import { CreateWebhookSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;
  return NextResponse.json({ object: "list", data: await listWebhooks(ctx.auth.tenantId) });
}

/** POST /api/v1/webhooks — register an endpoint; a signing secret is generated and returned once. */
export async function POST(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;

  let body;
  try {
    body = CreateWebhookSchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json({ error: "invalid input", details: err }, { status: 400 });
  }

  const secret = `whsec_${randomBytes(24).toString("base64url")}`;
  const created = await createWebhook(ctx.auth.tenantId, body.url, body.events ?? "*", secret);
  return NextResponse.json({ object: "webhook_endpoint", secret, ...created }, { status: 201 });
}
