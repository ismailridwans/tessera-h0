# Building an oversell-proof reservation engine on Amazon Aurora DSQL and Vercel

> *I built this project for the H0 Hackathon ("Hack the Zero Stack with Vercel v0
> and AWS Databases"). #H0Hackathon*

> Publish on dev.to, Medium, or builder.aws.com. Public, not unlisted. Add a screen
> recording or the architecture diagram as the cover image.

---

Every time a concert goes on sale, a sneaker drops, or a flash sale opens, the same
thing happens: thousands of buyers slam the same few inventory rows in the same
second. And over and over, software gets it wrong — it oversells the last seat,
double-books the last room, charges two people for one item. The fixes are usually
elaborate distributed locks bolted onto a database that was never designed for
globally-consistent writes.

I wanted to show that the *right database* makes this class of bug impossible. So I
built **Tessera**, an oversell-proof reservation engine, on **Amazon Aurora DSQL**
with a **Vercel** front end scaffolded in **v0**.

## Why this is a database problem, not an app problem

Picture the moment of truth: one unit left, two buyers — one routed to US-East, one
to US-West — both click "buy" at the same millisecond.

- On a **single-writer** database (Aurora PostgreSQL), one region's writes travel
  cross-region first; you're trading latency or correctness.
- On an **eventually consistent** multi-region store (DynamoDB global tables,
  last-writer-wins), both writes can succeed locally and reconcile *later* — which
  is exactly how you oversell.

**Aurora DSQL** is the one option that offers **active-active, multi-region writes
with strong consistency.** Both regional endpoints are the same logical database;
a read is always strongly consistent; there's no failover and no convergence
window to exploit. The reservation for the last unit can succeed in exactly one
place. That's the whole product in one sentence.

## The catch: optimistic concurrency loves to punish hot rows

DSQL doesn't use locks. It uses **optimistic concurrency control (OCC)**:
transactions run against a snapshot and, at COMMIT, any write-write conflict is
detected and the loser is rejected with `SQLSTATE 40001`. You retry.

That's elegant — until your whole sale is *one* SKU. A single `units_available`
counter row becomes a hot row, and a thousand concurrent buyers turn into a
thousand conflicting commits: a conflict storm.

The fix is the most important data-modeling decision in the project: **shard the
inventory.**

```sql
CREATE TABLE inventory_shards (
  sku_id          uuid    NOT NULL,
  shard_no        integer NOT NULL,
  units_available integer NOT NULL,
  PRIMARY KEY (sku_id, shard_no)
);
```

A SKU's units are spread across *K* shard rows. Concurrent buyers pick different
shards, so they touch different rows and rarely conflict — while strong consistency
still guarantees the global count is exact. The data model *is* the feature.

## The reservation: one transaction that can't go negative

```ts
// pick a shard that still has capacity (random spreads the writers)
const shard = await client.query(
  `SELECT shard_no FROM inventory_shards
    WHERE sku_id = $1 AND units_available >= $2
    ORDER BY random() LIMIT 1`, [skuId, qty]);

// decrement with a guard — this can never drop below zero
const dec = await client.query(
  `UPDATE inventory_shards
      SET units_available = units_available - $1
    WHERE sku_id = $2 AND shard_no = $3 AND units_available >= $1`,
  [qty, skuId, shardNo]);
```

If two transactions read the same shard at 1 unit and both try to take it, DSQL
detects the conflict at commit and rejects one. We wrap the whole thing in a retry
helper:

```ts
const RETRYABLE = new Set(["40001", "40P01"]);
export async function withOccRetry(fn, { maxRetries = 8 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); }
    catch (err) {
      if (!isRetryable(err) || attempt >= maxRetries) throw err;
      const backoff = Math.min(6 * 2 ** attempt, 250);
      await sleep(backoff / 2 + Math.random() * backoff); // jitter avoids a herd
    }
  }
}
```

The retried transaction reads the *committed* state, sees the unit is gone, and
either picks another shard or returns "sold out." Net effect across any amount of
concurrency: **every unit is allocated exactly once.**

## Designing around DSQL's other constraints (on purpose)

DSQL is PostgreSQL-compatible but intentionally omits things that don't scale in a
distributed system. Each omission became a deliberate decision:

- **No `SERIAL`/`BIGSERIAL`** → UUID primary keys (`gen_random_uuid()`), which need
  no cross-node coordination and never hotspot on insert.
- **No foreign keys / triggers / views** → referential integrity in the app layer;
  relationships declared with Drizzle `relations()` for type-safe joins.
- **No reliable secondary unique index at write time** (indexes build async) → an
  idempotency guard implemented as a table keyed by the idempotency string as its
  PRIMARY KEY. Same trick powers O(1), strongly-consistent API-key lookups.
- **Per-transaction limits** (rows / bytes / time) → batch work (like the cron that
  returns expired holds to inventory) is chunked.

## Connecting Next.js on Vercel — with zero stored secrets

The Vercel ↔ AWS integration uses **OIDC federation**: Vercel functions assume an
IAM role and mint short-lived Aurora DSQL auth tokens. No database password, no
committed AWS keys (which matters — the hackathon requires a public repo).

```ts
import { AuroraDSQLPool } from "@aws/aurora-dsql-node-postgres-connector";
import { awsCredentialsProvider } from "@vercel/functions/oidc";
import { attachDatabasePool } from "@vercel/functions";

const pool = new AuroraDSQLPool({
  host: process.env.DSQL_ENDPOINT, user: "admin", database: "postgres",
  port: 5432, ssl: { rejectUnauthorized: true }, max: 3,
  customCredentialsProvider: awsCredentialsProvider({ roleArn: process.env.AWS_ROLE_ARN }),
});
attachDatabasePool(pool); // Fluid Compute drains the pool cleanly
```

Fluid Compute lets one warm instance serve many concurrent requests from a shared
pool, so a small `max` is correct — and `attachDatabasePool` prevents connection
leaks. The IAM/OIDC role itself is provisioned with Terraform.

## Proving it

The most satisfying part is that the guarantee is testable. A load script fires
thousands of concurrent buyers at a single SKU:

```
$ TESSERA_API_KEY=tsk_… npm run loadtest -- 2000
Confirmed orders : 200
Sold-out replies : 1800
Oversold units (must be 0): 0
✅ PASS: 200 sold of 200 available. Never oversold.
```

And the integrity dashboard has a one-click **two-region race**: it launches
US-East and US-West at the last unit simultaneously and shows the photo finish —
one winner, one sold-out, `integrity: ok`.

## Takeaway

Overselling isn't a bug you fix with more application code; it's a property you get
for free when the database gives you strong consistency across regions. Aurora DSQL
makes that affordable and serverless, Vercel + v0 make the front end trivial, and
the interesting engineering moves to where it belongs: the data model.

*Built for #H0Hackathon. Front end in minutes, back end designed for scale.*
