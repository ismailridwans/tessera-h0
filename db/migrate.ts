import "dotenv/config";
import { pathToFileURL } from "node:url";
import { pool, isLocal } from "./client";

/**
 * Custom migration runner for Aurora DSQL.
 *
 * Why not `drizzle-kit push`? DSQL has rules that generic migration tools break:
 *   1) Exactly ONE DDL statement per transaction (and DDL/DML can't mix).
 *   2) Secondary indexes are created asynchronously: CREATE INDEX ASYNC.
 *
 * So we apply each statement on its own, in order, idempotently. Safe to re-run.
 */

const STATEMENTS: { label: string; sql: string }[] = [
  {
    label: "tenants",
    sql: `CREATE TABLE IF NOT EXISTS tenants (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            name text NOT NULL,
            slug text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          )`,
  },
  {
    label: "api_keys",
    sql: `CREATE TABLE IF NOT EXISTS api_keys (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            name text NOT NULL,
            key_prefix text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now(),
            last_used_at timestamptz,
            revoked_at timestamptz
          )`,
  },
  {
    label: "api_key_lookup",
    sql: `CREATE TABLE IF NOT EXISTS api_key_lookup (
            key_hash text PRIMARY KEY,
            api_key_id uuid NOT NULL,
            tenant_id uuid NOT NULL,
            revoked boolean NOT NULL DEFAULT false
          )`,
  },
  {
    label: "events",
    sql: `CREATE TABLE IF NOT EXISTS events (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            name text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          )`,
  },
  {
    label: "skus",
    sql: `CREATE TABLE IF NOT EXISTS skus (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            event_id uuid NOT NULL,
            name text NOT NULL,
            price_cents integer NOT NULL,
            shard_count integer NOT NULL DEFAULT 8,
            created_at timestamptz NOT NULL DEFAULT now()
          )`,
  },
  {
    label: "skus.kind (alter)",
    sql: `ALTER TABLE skus ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'quantity'`,
  },
  {
    label: "seats",
    sql: `CREATE TABLE IF NOT EXISTS seats (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            sku_id uuid NOT NULL,
            section text NOT NULL,
            row_label text NOT NULL,
            seat_no integer NOT NULL,
            label text NOT NULL,
            price_cents integer NOT NULL,
            status text NOT NULL DEFAULT 'available',
            hold_id uuid,
            held_by text,
            held_until timestamptz,
            order_id uuid
          )`,
  },
  {
    label: "inventory_shards",
    sql: `CREATE TABLE IF NOT EXISTS inventory_shards (
            sku_id uuid NOT NULL,
            shard_no integer NOT NULL,
            units_available integer NOT NULL,
            PRIMARY KEY (sku_id, shard_no)
          )`,
  },
  {
    label: "holds",
    sql: `CREATE TABLE IF NOT EXISTS holds (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            sku_id uuid NOT NULL,
            shard_no integer NOT NULL,
            qty integer NOT NULL DEFAULT 1,
            user_id text NOT NULL,
            status text NOT NULL DEFAULT 'held',
            region text,
            created_at timestamptz NOT NULL DEFAULT now(),
            expires_at timestamptz NOT NULL
          )`,
  },
  {
    label: "orders",
    sql: `CREATE TABLE IF NOT EXISTS orders (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            hold_id uuid NOT NULL,
            sku_id uuid NOT NULL,
            user_id text NOT NULL,
            amount_cents integer NOT NULL,
            region text,
            created_at timestamptz NOT NULL DEFAULT now()
          )`,
  },
  {
    label: "idempotency_keys",
    sql: `CREATE TABLE IF NOT EXISTS idempotency_keys (
            key text PRIMARY KEY,
            hold_id uuid NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          )`,
  },
  {
    label: "payments",
    sql: `CREATE TABLE IF NOT EXISTS payments (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            hold_id uuid NOT NULL,
            order_id uuid,
            amount_cents integer NOT NULL,
            currency text NOT NULL DEFAULT 'usd',
            provider text NOT NULL,
            provider_ref text,
            status text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          )`,
  },
  {
    label: "webhook_endpoints",
    sql: `CREATE TABLE IF NOT EXISTS webhook_endpoints (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            url text NOT NULL,
            secret text NOT NULL,
            events text NOT NULL DEFAULT '*',
            active boolean NOT NULL DEFAULT true,
            created_at timestamptz NOT NULL DEFAULT now()
          )`,
  },
  {
    label: "webhook_deliveries",
    sql: `CREATE TABLE IF NOT EXISTS webhook_deliveries (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            endpoint_id uuid NOT NULL,
            event text NOT NULL,
            status text NOT NULL,
            status_code integer,
            created_at timestamptz NOT NULL DEFAULT now()
          )`,
  },
  // Async secondary indexes (DSQL builds these in the background).
  { label: "idx holds(status,expires_at) [async]", sql: `CREATE INDEX ASYNC IF NOT EXISTS holds_status_expires_idx ON holds (status, expires_at)` },
  { label: "idx orders(tenant_id) [async]", sql: `CREATE INDEX ASYNC IF NOT EXISTS orders_tenant_idx ON orders (tenant_id, created_at)` },
  { label: "idx skus(tenant_id) [async]", sql: `CREATE INDEX ASYNC IF NOT EXISTS skus_tenant_idx ON skus (tenant_id)` },
  { label: "idx skus(event_id) [async]", sql: `CREATE INDEX ASYNC IF NOT EXISTS skus_event_idx ON skus (event_id)` },
  { label: "idx seats(sku_id,status) [async]", sql: `CREATE INDEX ASYNC IF NOT EXISTS seats_sku_idx ON seats (sku_id, status)` },
  { label: "idx api_keys(tenant_id) [async]", sql: `CREATE INDEX ASYNC IF NOT EXISTS api_keys_tenant_idx ON api_keys (tenant_id)` },
  { label: "idx webhook_endpoints(tenant_id) [async]", sql: `CREATE INDEX ASYNC IF NOT EXISTS webhook_tenant_idx ON webhook_endpoints (tenant_id)` },
];

/** Apply all DDL statements idempotently. Reusable by the CLI and the /api/admin/setup route. */
export async function runMigrations(log: (m: string) => void = () => {}): Promise<number> {
  let applied = 0;
  for (const stmt of STATEMENTS) {
    // Plain Postgres (local dev) has no CREATE INDEX ASYNC — strip it.
    const sql = isLocal ? stmt.sql.replace(/\s+ASYNC\b/g, "") : stmt.sql;
    const client = await pool.connect();
    try {
      await client.query(sql); // one DDL, its own implicit transaction
      log(`  ✓ ${stmt.label}`);
      applied++;
    } catch (err) {
      const msg = (err as Error).message;
      if (/already exists/i.test(msg)) {
        log(`  • ${stmt.label} (already exists)`);
      } else {
        log(`  ✗ ${stmt.label}: ${msg}`);
        throw err;
      }
    } finally {
      client.release();
    }
  }
  return applied;
}

async function main() {
  console.log(`Applying ${STATEMENTS.length} statements to Aurora DSQL...`);
  await runMigrations((m) => console.log(m));
  console.log("Migration complete.");
  await pool.end();
}

// Only run as a CLI (tsx db/migrate.ts) — NOT when imported by the setup route.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
