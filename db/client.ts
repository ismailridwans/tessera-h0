import { Pool } from "pg";
import { AuroraDSQLPool } from "@aws/aurora-dsql-node-postgres-connector";
import { awsCredentialsProvider } from "@vercel/functions/oidc";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { createPglitePool } from "./pglite-pool";
import * as schema from "./schema";

/**
 * Database pool — two modes, same schema and code (Aurora DSQL is PostgreSQL-compatible):
 *
 *  - LOCAL DEV: set DATABASE_URL to any Postgres (the bundled docker-compose.yml
 *    gives you one). No AWS needed — great for `npm run dev` on localhost.
 *  - PRODUCTION (Aurora DSQL): set DSQL_ENDPOINT (+ AWS_ROLE_ARN on Vercel for
 *    keyless OIDC auth). The connector mints short-lived IAM tokens; no password.
 *
 * Pool sizing is kept small: on Vercel, Fluid Compute serves many concurrent
 * requests from one warm instance's shared pool, and attachDatabasePool() drains
 * it cleanly on shutdown so connections don't leak.
 */

export const isLocal = Boolean(process.env.DATABASE_URL);
const isPglite = (process.env.DATABASE_URL ?? "").startsWith("pglite");

function createPool(): Pool {
  // Local: zero-install embedded Postgres (WASM) when DATABASE_URL=pglite://...
  if (isPglite) {
    return createPglitePool(process.env.DATABASE_URL!);
  }
  // Local: any real Postgres via a standard connection string.
  if (isLocal) {
    return new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  }

  // Accept BOTH the Vercel AWS/DSQL Marketplace var names (PGHOST/PGUSER/…,
  // injected automatically when you connect the integration) and the manual
  // DSQL_* names. The Marketplace path needs zero hand-entered env vars.
  const host = process.env.PGHOST ?? process.env.DSQL_ENDPOINT;
  if (!host) {
    throw new Error(
      "Missing DB host: connect the Vercel AWS → Aurora DSQL integration (sets PGHOST), " +
        "or set DSQL_ENDPOINT, or set DATABASE_URL for local dev.",
    );
  }
  const region = process.env.AWS_REGION ?? "us-east-1";
  const useOidc = Boolean(process.env.VERCEL && process.env.AWS_ROLE_ARN);

  return new AuroraDSQLPool({
    host,
    user: process.env.PGUSER ?? process.env.DSQL_USER ?? "admin",
    database: process.env.PGDATABASE ?? process.env.DSQL_DATABASE ?? "postgres",
    port: Number(process.env.PGPORT ?? 5432),
    ssl: { rejectUnauthorized: true },
    max: 3,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    // DSQL closes idle connections after ~1h; recycle under that.
    maxLifetimeSeconds: 3_000,
    ...(useOidc
      ? {
          customCredentialsProvider: awsCredentialsProvider({
            roleArn: process.env.AWS_ROLE_ARN!,
            clientConfig: { region },
          }),
        }
      : {}),
  });
}

// Cache the pool on globalThis so Next.js dev hot-reload reuses a single
// instance instead of spawning a new one (and, for PGlite, a second process on
// the same data directory) on every file edit.
const globalForPool = globalThis as unknown as { __tesseraPool?: Pool };

// Lazily construct the pool on FIRST USE, not at import. This lets `next build`
// (which imports every route's module graph) succeed without any DB env set, and
// means a missing/misconfigured DB only surfaces on the request that needs it —
// never as a build failure.
function realPool(): Pool {
  if (globalForPool.__tesseraPool) return globalForPool.__tesseraPool;
  const p = createPool();
  globalForPool.__tesseraPool = p;
  // attachDatabasePool manages Fluid Compute connection lifecycle; not needed
  // for the in-process PGlite adapter.
  if (!isPglite) attachDatabasePool(p);
  return p;
}

export const pool: Pool = new Proxy({} as Pool, {
  get(_t, prop) {
    const p = realPool() as unknown as Record<string | symbol, unknown>;
    const v = p[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(p) : v;
  },
});

let _db: ReturnType<typeof drizzle> | null = null;
export const db = new Proxy({} as ReturnType<typeof drizzle>, {
  get(_t, prop) {
    if (!_db) _db = drizzle(realPool(), { schema });
    const d = _db as unknown as Record<string | symbol, unknown>;
    const v = d[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(d) : v;
  },
});
