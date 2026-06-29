import "dotenv/config";
import { pathToFileURL } from "node:url";
import { pool } from "./client";
import { mintApiKey } from "@/lib/auth";

/**
 * Seed a demo tenant with one event, a few SKUs, and sharded inventory. The
 * headline SKU ("Front Row — Last Seat") has a single unit so you can demo the
 * two-region race for the very last seat. Prints an API key once — paste it into
 * the tenant console (/app/console), the SDK, or the load test.
 */

const DEMO_SLUG = process.env.DEMO_TENANT_SLUG ?? "demo";

interface SeedSku {
  name: string;
  priceCents: number;
  shardCount: number;
  totalUnits: number;
}

const SKUS: SeedSku[] = [
  { name: "Front Row — Last Seat", priceCents: 25000, shardCount: 1, totalUnits: 1 },
  { name: "General Admission", priceCents: 8000, shardCount: 16, totalUnits: 5000 },
  { name: "VIP Package", priceCents: 45000, shardCount: 8, totalUnits: 200 },
];

/** Wipe + reseed demo data; returns the minted API key. Reusable by CLI and /api/admin/setup. */
export async function runSeed(): Promise<{ tenantId: string; apiKey: string }> {
  console.log("Seeding demo data...");
  let tenantId = "";

  // Hold one connection for the bulk insert, then RELEASE it before minting the
  // API key — mintApiKey opens its own connection, and a single-connection local
  // database (PGlite) would otherwise deadlock waiting for this one.
  const client = await pool.connect();
  try {
    for (const t of [
      "webhook_deliveries",
      "webhook_endpoints",
      "payments",
      "idempotency_keys",
      "orders",
      "holds",
      "seats",
      "inventory_shards",
      "skus",
      "events",
      "api_key_lookup",
      "api_keys",
    ]) {
      await client.query(`DELETE FROM ${t}`);
    }
    await client.query(`DELETE FROM tenants WHERE slug = $1`, [DEMO_SLUG]);

    const tenant = await client.query<{ id: string }>(
      `INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id`,
      ["Demo Tickets Co.", DEMO_SLUG],
    );
    tenantId = tenant.rows[0].id;

    const event = await client.query<{ id: string }>(
      `INSERT INTO events (tenant_id, name) VALUES ($1, $2) RETURNING id`,
      [tenantId, "Tessera Live Demo — Summer Tour"],
    );
    const eventId = event.rows[0].id;

    for (const sku of SKUS) {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO skus (tenant_id, event_id, name, price_cents, shard_count)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [tenantId, eventId, sku.name, sku.priceCents, sku.shardCount],
      );
      const skuId = inserted.rows[0].id;

      const base = Math.floor(sku.totalUnits / sku.shardCount);
      let remainder = sku.totalUnits % sku.shardCount;
      for (let shardNo = 0; shardNo < sku.shardCount; shardNo++) {
        const units = base + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder--;
        await client.query(
          `INSERT INTO inventory_shards (sku_id, shard_no, units_available) VALUES ($1, $2, $3)`,
          [skuId, shardNo, units],
        );
      }
      console.log(`  ✓ ${sku.name} — ${sku.totalUnits} units / ${sku.shardCount} shard(s)`);
    }

    // Seated SKU — row-per-seat model.
    const seated = await client.query<{ id: string }>(
      `INSERT INTO skus (tenant_id, event_id, name, price_cents, shard_count, kind)
       VALUES ($1, $2, $3, $4, $5, 'seated') RETURNING id`,
      [tenantId, eventId, "Reserved Seating — Theatre", 18000, 1],
    );
    const seatedSkuId = seated.rows[0].id;
    const sections = [
      { name: "Orchestra", rows: ["A", "B", "C", "D"], perRow: 12, price: 18000 },
      { name: "Balcony", rows: ["A", "B", "C"], perRow: 10, price: 9000 },
    ];
    let seatCount = 0;
    for (const sec of sections) {
      for (const row of sec.rows) {
        for (let n = 1; n <= sec.perRow; n++) {
          await client.query(
            `INSERT INTO seats (tenant_id, sku_id, section, row_label, seat_no, label, price_cents)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [tenantId, seatedSkuId, sec.name, row, n, `${row}${n}`, sec.price],
          );
          seatCount++;
        }
      }
    }
    console.log(`  ✓ Reserved Seating — Theatre — ${seatCount} individual seats`);
  } finally {
    client.release();
  }

  const key = await mintApiKey(tenantId, "Seed key");
  return { tenantId, apiKey: key.raw };
}

async function main() {
  const { tenantId, apiKey } = await runSeed();
  console.log("\nSeed complete.");
  console.log("──────────────────────────────────────────────────────────────");
  console.log(`  Tenant ID : ${tenantId}`);
  console.log(`  API KEY   : ${apiKey}`);
  console.log("  ^ shown once. Use it in /app/console, the SDK, or the load test.");
  console.log("──────────────────────────────────────────────────────────────");
  await pool.end();
}

// Only run as a CLI (tsx db/seed.ts) — NOT when imported by the setup route.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
