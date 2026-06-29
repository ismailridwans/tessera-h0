# Bonus content pieces (#H0Hackathon)

The rules award **+0.2 per published piece, up to +0.6** (max 3 pieces). Each must
be **public** (not unlisted) and include a line stating it was created for the
hackathon. Below are three ready-to-publish pieces. Pair them with the long-form
[BLOG_POST.md](BLOG_POST.md) — pick any three distinct platforms.

Suggested distribution:
1. **Long blog** → dev.to / Medium / builder.aws.com (BLOG_POST.md)
2. **LinkedIn post** (below)
3. **X/Twitter thread** (below)

---

## 1) LinkedIn post

I built an oversell-proof reservation engine this week — and the trick was picking
the right database, not writing more code.

When a ticket sale or product drop goes live, thousands of buyers hit the same few
inventory rows at once. Naive apps oversell the last unit and double-book. The
usual fix is fragile distributed locks.

Instead I leaned on **Amazon Aurora DSQL** — serverless, multi-region, active-active
writes with *strong consistency*. Two buyers in two regions can click "buy the last
seat" at the same instant and exactly one wins. No locks. The database guarantees
it.

The interesting engineering was designing around DSQL's optimistic concurrency:
shard inventory across rows so a hot SKU doesn't become one hot row, retry on
conflict with jitter, UUID keys, app-level referential integrity. Front end
scaffolded in v0 and deployed on Vercel with keyless OIDC auth — no DB passwords.

A load test of 2,000 concurrent buyers against one SKU: never oversold. That's the
whole point.

Built for the H0 Hackathon. Front end in minutes, back end designed for scale.
#H0Hackathon #AWS #AuroraDSQL #Vercel #Serverless

---

## 2) X / Twitter thread

**1/** Overselling the last ticket is a database problem, not an app problem. I
built Tessera to prove it — an oversell-proof reservation engine on Amazon Aurora
DSQL + Vercel. Built for #H0Hackathon. 🧵

**2/** The moment of truth: 1 unit left, two buyers in two regions click "buy" at
the same millisecond. Single-writer DBs make you choose latency vs correctness.
Eventually-consistent multi-region stores let BOTH succeed and reconcile later =
oversell.

**3/** Aurora DSQL is the one option with active-active multi-region writes AND
strong consistency. Both endpoints are one logical DB. The reservation for the last
unit can only succeed in one place. No locks needed.

**4/** Catch: DSQL uses optimistic concurrency (no locks; conflicts rejected at
commit with 40001). One hot SKU = one hot row = conflict storm. Fix: SHARD the
inventory across rows so concurrent buyers touch different rows. The data model is
the feature.

**5/** Each reservation is one txn with a guarded `UPDATE … WHERE units_available >=
qty` (can't go negative) + retry-with-jitter on conflict. UUID keys (no SERIAL),
app-level referential integrity (no FKs). Every choice shaped to DSQL's physics.

**6/** Vercel + v0 for the front end. Auth via OIDC → IAM short-lived tokens, zero
stored secrets. Load test: 2,000 concurrent buyers at one SKU → never oversold.
Front end in minutes, back end designed for scale. #H0Hackathon #AuroraDSQL #Vercel

---

## 3) builder.aws.com short post

**Title:** Making overselling impossible with Aurora DSQL's strong consistency

*Created for the H0 Hackathon. #H0Hackathon*

High-demand drops concentrate traffic on a handful of inventory rows — the exact
spot where lightweight data layers oversell and double-book. I built Tessera to
make that impossible by choosing Amazon Aurora DSQL for its defining capability:
serverless, multi-region, **active-active writes with strong consistency**.

Two key lessons for anyone building on DSQL:

1. **Embrace OCC by sharding hot rows.** DSQL rejects conflicting writes at commit
   (`SQLSTATE 40001`) instead of locking. A single popular SKU becomes a hot row
   and a conflict storm. Spreading a SKU's units across K shard rows keeps
   concurrent writers on different rows; a guarded `UPDATE ... WHERE units_available
   >= qty` plus retry-with-jitter gives you exactly-once allocation at any scale.

2. **Design with the constraints, not against them.** No `SERIAL` → UUID keys. No
   foreign keys/triggers → app-level referential integrity. Async secondary indexes
   → use PK-keyed lookup tables for strongly-consistent unique guards (idempotency,
   API-key auth). Keep each transaction under DSQL's row/byte/time limits.

Connected to a Next.js app on Vercel via OIDC → IAM (no stored DB password). A
2,000-buyer load test against one SKU confirms it: never oversold.

*Front end in minutes, back end designed for scale.* #H0Hackathon
