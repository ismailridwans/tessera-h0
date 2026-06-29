import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/api";
import { listEvents, createEvent } from "@/lib/catalog";
import { CreateEventSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;
  return NextResponse.json({ object: "list", data: await listEvents(ctx.auth.tenantId) });
}

export async function POST(req: Request) {
  const ctx = await requireTenant(req);
  if ("response" in ctx) return ctx.response;

  let body;
  try {
    body = CreateEventSchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json({ error: "invalid input", details: err }, { status: 400 });
  }

  return NextResponse.json(
    { object: "event", ...(await createEvent(ctx.auth.tenantId, body.name)) },
    { status: 201 },
  );
}
