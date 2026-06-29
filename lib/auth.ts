import { createHash, randomBytes } from "node:crypto";
import { pool, isLocal } from "@/db/client";

/**
 * API-key authentication for the public Tessera API.
 *
 * Keys are shown to the tenant exactly once at creation; we store only a SHA-256
 * hash plus a short prefix for display. Lookups go through `api_key_lookup`,
 * which is keyed by the hash as its PRIMARY KEY — a strongly-consistent, O(1)
 * guard that needs no asynchronous secondary index (the DSQL-idiomatic pattern).
 */

export class AuthError extends Error {
  constructor(message = "invalid or missing API key") {
    super(message);
    this.name = "AuthError";
  }
}

export interface AuthContext {
  tenantId: string;
  apiKeyId: string;
}

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function generateApiKey(): { raw: string; prefix: string; hash: string } {
  const raw = `tsk_${randomBytes(24).toString("base64url")}`;
  return { raw, prefix: raw.slice(0, 12), hash: sha256(raw) };
}

/** Resolve the tenant for a request from its `Authorization: Bearer <key>`. */
export async function authenticateTenant(req: Request): Promise<AuthContext> {
  const header = req.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new AuthError();

  const hash = sha256(match[1].trim());
  const res = await pool.query<{ api_key_id: string; tenant_id: string; revoked: boolean }>(
    `SELECT api_key_id, tenant_id, revoked FROM api_key_lookup WHERE key_hash = $1`,
    [hash],
  );
  if (!res.rowCount || res.rows[0].revoked) throw new AuthError();

  // best-effort usage tracking; never blocks the request. Skipped locally to keep
  // the single-connection PGlite dev database under light load.
  if (!isLocal) {
    pool
      .query(`UPDATE api_keys SET last_used_at = now() WHERE id = $1`, [res.rows[0].api_key_id])
      .catch(() => {});
  }

  return { tenantId: res.rows[0].tenant_id, apiKeyId: res.rows[0].api_key_id };
}

export interface NewApiKey {
  id: string;
  name: string;
  prefix: string;
  /** Full secret — returned only at creation time, never stored. */
  raw: string;
}

export async function mintApiKey(tenantId: string, name: string): Promise<NewApiKey> {
  const { raw, prefix, hash } = generateApiKey();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO api_keys (tenant_id, name, key_prefix) VALUES ($1, $2, $3) RETURNING id`,
      [tenantId, name, prefix],
    );
    const id = inserted.rows[0].id;
    await client.query(
      `INSERT INTO api_key_lookup (key_hash, api_key_id, tenant_id) VALUES ($1, $2, $3)`,
      [hash, id, tenantId],
    );
    await client.query("COMMIT");
    return { id, name, prefix, raw };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export async function listApiKeys(tenantId: string): Promise<ApiKeyRow[]> {
  const res = await pool.query<{
    id: string;
    name: string;
    key_prefix: string;
    created_at: string;
    last_used_at: string | null;
    revoked_at: string | null;
  }>(
    `SELECT id, name, key_prefix, created_at, last_used_at, revoked_at
       FROM api_keys WHERE tenant_id = $1 ORDER BY created_at DESC`,
    [tenantId],
  );
  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    prefix: r.key_prefix,
    createdAt: r.created_at,
    lastUsedAt: r.last_used_at,
    revokedAt: r.revoked_at,
  }));
}

export async function revokeApiKey(tenantId: string, keyId: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const upd = await client.query(
      `UPDATE api_keys SET revoked_at = now() WHERE id = $1 AND tenant_id = $2 AND revoked_at IS NULL`,
      [keyId, tenantId],
    );
    await client.query(
      `UPDATE api_key_lookup SET revoked = true WHERE api_key_id = $1 AND tenant_id = $2`,
      [keyId, tenantId],
    );
    await client.query("COMMIT");
    return (upd.rowCount ?? 0) > 0;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
