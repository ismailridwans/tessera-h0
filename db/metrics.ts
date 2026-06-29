import { pool } from "./client";
import { occStats } from "./occ";

export interface SkuMetric {
  skuId: string;
  name: string;
  shardCount: number;
  unitsRemaining: number;
  unitsSold: number;
  shards: { shardNo: number; unitsAvailable: number }[];
}

export interface IntegritySnapshot {
  skus: SkuMetric[];
  totals: {
    unitsRemaining: number;
    unitsSold: number;
    activeHolds: number;
    /** MUST be 0. The whole product promise: no shard ever goes negative. */
    oversoldShards: number;
  };
  occ: { committed: number; conflicts: number; retries: number };
  ordersByRegion: { region: string; orders: number }[];
}

/**
 * Single snapshot powering the integrity dashboard. Queries run sequentially and
 * defensively so the dashboard always renders a valid shape — a transient DB
 * hiccup degrades to zeros instead of 500-ing the page.
 */
export async function getIntegritySnapshot(): Promise<IntegritySnapshot> {
  const rows = async <T extends Record<string, unknown>>(sql: string): Promise<T[]> => {
    try {
      return (await pool.query<T>(sql)).rows;
    } catch {
      return [];
    }
  };

  const skuRows = { rows: await rows<{ id: string; name: string; shard_count: number }>(
    `SELECT id, name, shard_count FROM skus WHERE kind <> 'seated' ORDER BY name`,
  ) };
  const shardRows = { rows: await rows<{ sku_id: string; shard_no: number; units_available: number }>(
    `SELECT sku_id, shard_no, units_available FROM inventory_shards ORDER BY sku_id, shard_no`,
  ) };
  const soldRows = { rows: await rows<{ sku_id: string; sold: string }>(
    `SELECT o.sku_id, COALESCE(SUM(h.qty), 0)::int AS sold
       FROM orders o JOIN holds h ON h.id = o.hold_id
      GROUP BY o.sku_id`,
  ) };
  const holdsRow = { rows: await rows<{ n: string }>(
    `SELECT COUNT(*)::int AS n FROM holds WHERE status = 'held'`,
  ) };
  const oversoldRow = { rows: await rows<{ n: string }>(
    `SELECT COUNT(*)::int AS n FROM inventory_shards WHERE units_available < 0`,
  ) };
  const regionRows = { rows: await rows<{ region: string; orders: string }>(
    `SELECT COALESCE(region, 'unknown') AS region, COUNT(*)::int AS orders
       FROM orders GROUP BY region ORDER BY orders DESC`,
  ) };

  const shardsBySku = new Map<string, { shardNo: number; unitsAvailable: number }[]>();
  for (const r of shardRows.rows) {
    const list = shardsBySku.get(r.sku_id) ?? [];
    list.push({ shardNo: r.shard_no, unitsAvailable: r.units_available });
    shardsBySku.set(r.sku_id, list);
  }
  const soldBySku = new Map(soldRows.rows.map((r) => [r.sku_id, Number(r.sold)]));

  const skus: SkuMetric[] = skuRows.rows.map((s) => {
    const shards = shardsBySku.get(s.id) ?? [];
    const unitsRemaining = shards.reduce((a, b) => a + b.unitsAvailable, 0);
    return {
      skuId: s.id,
      name: s.name,
      shardCount: s.shard_count,
      unitsRemaining,
      unitsSold: soldBySku.get(s.id) ?? 0,
      shards,
    };
  });

  return {
    skus,
    totals: {
      unitsRemaining: skus.reduce((a, b) => a + b.unitsRemaining, 0),
      unitsSold: skus.reduce((a, b) => a + b.unitsSold, 0),
      activeHolds: Number(holdsRow.rows[0]?.n ?? 0),
      oversoldShards: Number(oversoldRow.rows[0]?.n ?? 0),
    },
    occ: { committed: occStats.committed, conflicts: occStats.conflicts, retries: occStats.retries },
    ordersByRegion: regionRows.rows.map((r) => ({ region: r.region, orders: Number(r.orders) })),
  };
}

export interface ActivityItem {
  id: string;
  skuName: string;
  amountCents: number;
  region: string | null;
  createdAt: string;
}

/** Most recent confirmed orders for the live activity feed. */
export async function getRecentActivity(tenantId: string, limit = 12): Promise<ActivityItem[]> {
  const r = await pool.query<{
    id: string;
    sku_name: string;
    amount_cents: number;
    region: string | null;
    created_at: string | Date;
  }>(
    `SELECT o.id, s.name AS sku_name, o.amount_cents, o.region, o.created_at
       FROM orders o JOIN skus s ON s.id = o.sku_id
      WHERE o.tenant_id = $1
      ORDER BY o.created_at DESC
      LIMIT $2`,
    [tenantId, limit],
  );
  return r.rows.map((o) => ({
    id: o.id,
    skuName: o.sku_name,
    amountCents: o.amount_cents,
    region: o.region,
    createdAt: new Date(o.created_at).toISOString(),
  }));
}

/** Live stock for one SKU = sum across its shards. */
export async function getStock(skuId: string): Promise<{ unitsRemaining: number; shards: number }> {
  const res = await pool.query<{ remaining: string; shards: string }>(
    `SELECT COALESCE(SUM(units_available), 0)::int AS remaining, COUNT(*)::int AS shards
       FROM inventory_shards WHERE sku_id = $1`,
    [skuId],
  );
  return {
    unitsRemaining: Number(res.rows[0]?.remaining ?? 0),
    shards: Number(res.rows[0]?.shards ?? 0),
  };
}
