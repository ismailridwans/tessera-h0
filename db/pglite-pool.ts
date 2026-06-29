import { PGlite } from "@electric-sql/pglite";
import type { Pool } from "pg";

/**
 * A minimal `pg.Pool`-compatible adapter backed by PGlite (Postgres compiled to
 * WASM, running in-process). It lets the WHOLE app run on localhost with zero
 * install — no Docker, no Postgres server — when DATABASE_URL starts with
 * `pglite://`. Aurora DSQL is PostgreSQL-compatible, so the same schema and SQL
 * run unchanged.
 *
 * PGlite is a single connection, so we serialize all access behind an async
 * mutex: a transaction opened via connect() holds the lock until release(), and
 * standalone pool.query() calls take the lock for the duration of one query.
 * This keeps BEGIN/COMMIT blocks from interleaving. Concurrency is reduced
 * (fine for local dev); correctness — and the no-oversell guarantee — is intact.
 */

interface PgResult<T> {
  rows: T[];
  rowCount: number;
}

function toResult<T>(r: { rows: T[]; affectedRows?: number }): PgResult<T> {
  const rowCount = r.affectedRows && r.affectedRows > 0 ? r.affectedRows : r.rows?.length ?? 0;
  return { rows: r.rows ?? [], rowCount };
}

class Mutex {
  private locked = false;
  private waiters: Array<() => void> = [];

  async acquire(): Promise<() => void> {
    while (this.locked) {
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    }
    this.locked = true;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.locked = false;
      this.waiters.shift()?.();
    };
  }
}

class PGlitePool {
  private pg: PGlite;
  private mutex = new Mutex();

  constructor(dataDir: string) {
    this.pg = new PGlite(dataDir);
  }

  // pool.query(text, params) — takes the lock for one statement.
  async query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<PgResult<T>> {
    const release = await this.mutex.acquire();
    try {
      const r = await this.pg.query<T>(text, params as unknown[]);
      return toResult<T>(r);
    } finally {
      release();
    }
  }

  // pool.connect() — holds the lock until the returned client is released, so a
  // BEGIN/COMMIT block runs without any other statement interleaving.
  async connect() {
    const release = await this.mutex.acquire();
    return {
      query: async <T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<PgResult<T>> => {
        const r = await this.pg.query<T>(text, params as unknown[]);
        return toResult<T>(r);
      },
      release: () => release(),
    };
  }

  async end(): Promise<void> {
    await this.pg.close();
  }

  // attachDatabasePool / pg internals occasionally probe for an event emitter.
  on(): this {
    return this;
  }
}

/** Parse `pglite://./dir` (or `pglite:memory`) into a data dir, then build the pool. */
export function createPglitePool(url: string): Pool {
  const rest = url.replace(/^pglite:\/\//, "").replace(/^pglite:/, "");
  const dataDir = !rest || rest === "memory" ? "memory://" : rest;
  return new PGlitePool(dataDir) as unknown as Pool;
}
