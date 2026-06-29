import { pool } from "@/db/client";

/**
 * The first-party reference storefront (and demo race) act on behalf of a single
 * "demo" tenant so they don't need an API key in the browser. External customers
 * use API keys instead (see lib/auth.ts).
 */

const DEMO_SLUG = process.env.DEMO_TENANT_SLUG ?? "demo";
let cachedDemoTenantId: string | null = null;

export async function getDefaultTenantId(): Promise<string> {
  if (cachedDemoTenantId) return cachedDemoTenantId;
  const res = await pool.query<{ id: string }>(
    `SELECT id FROM tenants WHERE slug = $1 LIMIT 1`,
    [DEMO_SLUG],
  );
  if (!res.rowCount) {
    throw new Error(`No demo tenant (slug="${DEMO_SLUG}"). Run \`npm run db:seed\`.`);
  }
  cachedDemoTenantId = res.rows[0].id;
  return cachedDemoTenantId;
}

export async function createTenant(name: string, slug: string): Promise<string> {
  const res = await pool.query<{ id: string }>(
    `INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id`,
    [name, slug],
  );
  return res.rows[0].id;
}
