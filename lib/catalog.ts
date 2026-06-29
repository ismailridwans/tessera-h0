import { pool } from "@/db/client";

/** Tenant-scoped catalog + reporting reads/writes used by the public API and admin console. */

export async function listEvents(tenantId: string) {
  const r = await pool.query<{ id: string; name: string; created_at: string }>(
    `SELECT id, name, created_at FROM events WHERE tenant_id = $1 ORDER BY created_at DESC`,
    [tenantId],
  );
  return r.rows.map((e) => ({ id: e.id, name: e.name, createdAt: e.created_at }));
}

export async function createEvent(tenantId: string, name: string) {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO events (tenant_id, name) VALUES ($1, $2) RETURNING id`,
    [tenantId, name],
  );
  return { id: r.rows[0].id, name };
}

export async function listSkus(tenantId: string) {
  const r = await pool.query<{
    id: string;
    event_id: string;
    name: string;
    price_cents: number;
    shard_count: number;
    remaining: string;
    sold: string;
  }>(
    `SELECT s.id, s.event_id, s.name, s.price_cents, s.shard_count,
            COALESCE(SUM(i.units_available), 0)::int AS remaining,
            COALESCE((SELECT SUM(h.qty)::int FROM orders o JOIN holds h ON h.id = o.hold_id
                       WHERE o.sku_id = s.id), 0) AS sold
       FROM skus s
       LEFT JOIN inventory_shards i ON i.sku_id = s.id
      WHERE s.tenant_id = $1 AND s.kind <> 'seated'
      GROUP BY s.id, s.event_id, s.name, s.price_cents, s.shard_count
      ORDER BY s.price_cents DESC`,
    [tenantId],
  );
  return r.rows.map((s) => {
    const remaining = Number(s.remaining);
    const sold = Number(s.sold);
    return {
      id: s.id,
      eventId: s.event_id,
      name: s.name,
      priceCents: s.price_cents,
      shardCount: s.shard_count,
      remaining,
      sold,
      total: remaining + sold,
    };
  });
}

export interface CreateSkuInput {
  tenantId: string;
  eventId: string;
  name: string;
  priceCents: number;
  shardCount: number;
  totalUnits: number;
}

export async function createSku(input: CreateSkuInput) {
  const { tenantId, eventId, name, priceCents } = input;
  const shardCount = Math.max(1, Math.min(64, input.shardCount));
  const totalUnits = Math.max(0, input.totalUnits);

  // verify the event belongs to the tenant (app-level referential integrity)
  const ev = await pool.query(`SELECT 1 FROM events WHERE id = $1 AND tenant_id = $2`, [
    eventId,
    tenantId,
  ]);
  if (!ev.rowCount) throw new Error("event not found for tenant");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO skus (tenant_id, event_id, name, price_cents, shard_count)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [tenantId, eventId, name, priceCents, shardCount],
    );
    const skuId = inserted.rows[0].id;

    const base = Math.floor(totalUnits / shardCount);
    let remainder = totalUnits % shardCount;
    for (let shardNo = 0; shardNo < shardCount; shardNo++) {
      const units = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;
      await client.query(
        `INSERT INTO inventory_shards (sku_id, shard_no, units_available) VALUES ($1, $2, $3)`,
        [skuId, shardNo, units],
      );
    }
    await client.query("COMMIT");
    return { id: skuId, name, priceCents, shardCount, totalUnits };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function listOrders(tenantId: string, limit = 50) {
  const r = await pool.query<{
    id: string;
    sku_id: string;
    user_id: string;
    amount_cents: number;
    region: string | null;
    created_at: string;
  }>(
    `SELECT id, sku_id, user_id, amount_cents, region, created_at
       FROM orders WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [tenantId, limit],
  );
  return r.rows.map((o) => ({
    id: o.id,
    skuId: o.sku_id,
    userId: o.user_id,
    amountCents: o.amount_cents,
    region: o.region,
    createdAt: o.created_at,
  }));
}

export async function listWebhooks(tenantId: string) {
  const r = await pool.query<{ id: string; url: string; events: string; active: boolean; created_at: string }>(
    `SELECT id, url, events, active, created_at FROM webhook_endpoints WHERE tenant_id = $1 ORDER BY created_at DESC`,
    [tenantId],
  );
  return r.rows.map((w) => ({
    id: w.id,
    url: w.url,
    events: w.events,
    active: w.active,
    createdAt: w.created_at,
  }));
}

export async function listWebhookDeliveries(tenantId: string, limit = 15) {
  const r = await pool.query<{
    id: string;
    event: string;
    status: string;
    status_code: number | null;
    url: string;
    created_at: string | Date;
  }>(
    `SELECT d.id, d.event, d.status, d.status_code, e.url, d.created_at
       FROM webhook_deliveries d
       JOIN webhook_endpoints e ON e.id = d.endpoint_id
      WHERE d.tenant_id = $1
      ORDER BY d.created_at DESC
      LIMIT $2`,
    [tenantId, limit],
  );
  return r.rows.map((d) => ({
    id: d.id,
    event: d.event,
    status: d.status,
    statusCode: d.status_code,
    url: d.url,
    createdAt: new Date(d.created_at).toISOString(),
  }));
}

export async function createWebhook(tenantId: string, url: string, events: string, secret: string) {
  if (!url.startsWith("https://") && !url.startsWith("http://localhost")) {
    throw new Error("Webhook URL must be HTTPS");
  }
  try {
    const parsedUrl = new URL(url);
    if (
      (parsedUrl.hostname !== "localhost" && parsedUrl.hostname.startsWith("127.")) ||
      parsedUrl.hostname.startsWith("10.") ||
      parsedUrl.hostname.startsWith("192.168.") ||
      parsedUrl.hostname.endsWith(".local") ||
      parsedUrl.hostname.match(/^172\.(1[6-9]|2\d|3[0-1])\./)
    ) {
      throw new Error("Invalid webhook URL hostname");
    }
  } catch (err) {
    throw new Error("Invalid webhook URL");
  }

  const r = await pool.query<{ id: string }>(
    `INSERT INTO webhook_endpoints (tenant_id, url, secret, events) VALUES ($1, $2, $3, $4) RETURNING id`,
    [tenantId, url, secret, events || "*"],
  );
  return { id: r.rows[0].id, url, events: events || "*" };
}
