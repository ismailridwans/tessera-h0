/**
 * Optimistic Concurrency Control (OCC) retry helper for Aurora DSQL.
 *
 * DSQL never blocks writers with locks. Instead, conflicting transactions are
 * detected at COMMIT and the loser is rejected with SQLSTATE 40001
 * (serialization failure). The application is expected to retry. This wrapper is
 * the single place that does it — with exponential backoff + jitter so a burst
 * of conflicting buyers doesn't retry in lockstep (a thundering herd).
 *
 * We also retry our own RetryableConflict (raised when a guarded inventory
 * UPDATE matches zero rows, meaning another committed txn took the units first).
 */

const RETRYABLE_SQLSTATES = new Set([
  "40001", // serialization_failure — the OCC conflict
  "40P01", // deadlock_detected (defensive; DSQL is lock-free but keep it safe)
  "53300", // too_many_connections — transient under load
  "08006", // connection failure — transient
]);

export class RetryableConflict extends Error {
  constructor(message = "inventory shard taken concurrently") {
    super(message);
    this.name = "RetryableConflict";
  }
}

export class SoldOut extends Error {
  constructor(message = "sold out") {
    super(message);
    this.name = "SoldOut";
  }
}

// Lightweight in-process counters powering the integrity dashboard. They reset
// per function instance — fine for a demo; persist to a table if you need
// cross-instance accuracy.
export const occStats = {
  retries: 0,
  conflicts: 0,
  committed: 0,
};

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

function isRetryable(err: unknown): boolean {
  if (err instanceof RetryableConflict) return true;
  const code = (err as { code?: string } | null)?.code;
  return code != null && RETRYABLE_SQLSTATES.has(code);
}

export async function withOccRetry<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const maxRetries = opts.maxRetries ?? 8;
  const baseDelayMs = opts.baseDelayMs ?? 6;
  const maxDelayMs = opts.maxDelayMs ?? 250;

  let attempt = 0;
  for (;;) {
    try {
      const result = await fn();
      occStats.committed++;
      return result;
    } catch (err) {
      if (!isRetryable(err) || attempt >= maxRetries) throw err;
      occStats.conflicts++;
      occStats.retries++;
      const backoff = Math.min(baseDelayMs * 2 ** attempt, maxDelayMs);
      const jitter = Math.random() * backoff;
      await sleep(backoff / 2 + jitter);
      attempt++;
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
