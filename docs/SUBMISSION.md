# Devpost submission — copy/paste fields

**Project name:** Tessera

**Tagline:** Every unit sold exactly once — anywhere on Earth, in real time.

**Track:** Monetizable B2B app (reservation-correctness-as-a-service)

**AWS database used:** Amazon Aurora DSQL

---

## Elevator pitch (≤ 200 chars)
The oversell-proof reservation engine. Tessera uses Aurora DSQL's multi-region
strong consistency to guarantee the last seat is sold exactly once — no locks, no
double-bookings — and ships it as a B2B API.

## Inspiration
Every high-demand drop — concert tickets, hotel rooms, sneaker releases, flash
sales — concentrates traffic on a handful of inventory rows the instant it opens.
That's exactly where lightweight data layers fail: they oversell, double-book, and
hand the same unit to two buyers. Companies paper over it with brittle distributed
locks. We wanted to show that the *right database* makes overselling structurally
impossible.

## What it does
Tessera is a B2B platform that makes any drop oversell-proof. Buyers reserve and
confirm inventory through an API; the system guarantees that every unit is
allocated **exactly once**, even when buyers in different AWS regions race for the
last one at the same millisecond. It ships:

- a reference **storefront** (`/demo`),
- a **business + reliability command center** (`/app`) — live usage-metered billing,
  platform MRR, a **"revenue protected from oversell" ROI metric**, unit economics,
  real p99 write latency, the OCC engine, and multi-region write distribution,
- an **integrity dashboard** (`/app/integrity`) with a one-click two-region race that
  proves zero oversell,
- **seat-level, row-per-seat reserved seating** (`/app/seats`) claimed in real time,
- a tenant **console** (`/app/console`), an API-key-authenticated **REST API**
  (`/api/v1`), a **TypeScript SDK**, payment capture, and **HMAC-signed webhooks**.

## How we built it
- **Front end:** Next.js (App Router) scaffolded with v0, deployed on Vercel with
  Fluid Compute, Server Actions, ISR, edge middleware, and a Vercel cron job.
- **Back end:** **Amazon Aurora DSQL** — serverless, multi-region, active-active
  writes with strong consistency.
- **Auth:** Vercel OIDC → AWS IAM short-lived tokens (no stored DB password, no
  committed AWS keys). Terraform provisions the IAM/OIDC role.
- **The data model is the product.** Inventory is **sharded** across rows so a hot
  SKU never becomes a single hot row that DSQL's optimistic concurrency control
  would reject in a conflict storm. Each reservation is one transaction whose
  guarded `UPDATE ... WHERE units_available >= qty` can never go negative; conflicts
  surface at commit as `SQLSTATE 40001` and are retried with backoff + jitter.
  UUID primary keys (no `SERIAL` in DSQL), application-level referential integrity
  (no foreign keys in DSQL), idempotency via a PK-keyed lookup table, and every
  write transaction kept well under DSQL's per-transaction limits.

## Which AWS database, and why
**Aurora DSQL.** Overselling is the textbook eventual-consistency failure. Aurora
PostgreSQL has a single writer; DynamoDB global tables are eventually consistent
(last-writer-wins). Only DSQL gives **active-active multi-region writes with strong
consistency**, so a reservation for the last unit succeeds in exactly one place
with no application-level locking. The app is, in effect, a live demonstration of
why Aurora DSQL exists.

## Challenges we ran into
DSQL's optimistic concurrency means a popular SKU is a hot row that triggers
conflict storms — solved with sharded inventory + retry-with-jitter. DSQL has no
foreign keys, triggers, or `SERIAL`, so we moved referential integrity into the app
and used UUID keys. Serverless connection management on Vercel was handled with
Fluid Compute + `attachDatabasePool`.

## Accomplishments we're proud of
A load test fires thousands of concurrent buyers at one SKU and it never oversells —
provably, with `oversold units = 0` on the dashboard. The whole thing type-checks,
unit-tests, and builds in CI, and the database integration reflects real
engineering decisions rather than generated boilerplate. On top of correctness we
built the **monetization story a B2B judge wants to see**: a live command center
that turns raw reservation volume into usage-metered billing, platform MRR, gross
margin, and a *revenue-protected-from-oversell* ROI figure — every number computed
live from real data against a transparent, on-screen pricing model.

## What's next
Waitlists with automatic promotion on hold expiry, a fraud/abuse signal shared
across tenants, multi-currency settlement, audit-log export for SOC 2, and a real
Stripe adapter behind the existing payment abstraction.

---

## Testing Instructions  (paste into the Devpost "Testing Instructions" field)

**No login wall — the entire app is open to judges.** No account or sign-up required.

- **Marketing site:** `/`
- **Live storefront:** `/demo` — click **Buy now** to reserve + confirm a ticket. The
  mock payment provider auto-approves; use payment token **`tok_fail`** to see the
  decline path.
- **Dashboard (start here):** `/app` — the business + reliability command center
  (live metered billing, revenue-protected ROI, p99 latency, OCC engine, shard heat).
- **Integrity proof:** `/app/integrity` — click **"Fire two buyers at the last unit"**.
  Two AWS regions race for the final unit; **exactly one wins** and **oversold = 0**.
- **Seat map:** `/app/seats` — claim individual seats; a taken seat can't be double-booked.
- **Tenant Console (the public API surface):** `/app/console` — paste an API key to
  manage catalog, orders, keys, and webhooks. **Judge test key:**
  `____PASTE THE tsk_… KEY PRINTED BY `npm run db:seed` ON YOUR DSQL DEPLOYMENT____`
  (or click **Mint key** after connecting once).
- **API & SDK reference:** `/docs`.

> If you password-protect the Vercel deployment, add the password here too. Do **not**
> set the project to "request access" — judges must be able to open it directly.

## Before you submit — quick reminders
- **Vercel Team ID:** vercel.com → select your team → **Settings → General → Team ID**
  (`team_XXXXX`). Available on a free account.
- **Storage screenshot:** Vercel project → **Storage** → open the Aurora DSQL resource →
  screenshot the configuration page (proof of AWS DB usage).
- **Track:** Monetizable B2B.   **Database (dropdown):** Amazon Aurora DSQL.
- **Architecture diagram:** upload [`architecture.svg`](architecture.svg) (a real
  diagram, not a list).
- Confirm the published `*.vercel.app` link is **live (not localhost)** and teammates
  have accepted invites.

---

## Required submission deliverables — checklist
- [ ] **Text description** (this document) naming the AWS database (Aurora DSQL)
- [ ] **Demo video < 3 min** on YouTube (see [DEMO_SCRIPT.md](DEMO_SCRIPT.md)) — explains the DB + shows it working
- [ ] **Published Vercel project link** (your `*.vercel.app` URL)
- [ ] **Vercel Team ID** (Dashboard → team → Settings → General → Team ID)
- [ ] **Architecture diagram** (see [architecture.mmd](architecture.mmd) + the rendered diagram)
- [ ] **Storage Configuration screenshot** from Vercel/v0 showing the connected Aurora DSQL resource
- [ ] **Bonus content** published with #H0Hackathon (see [BLOG_POST.md](BLOG_POST.md) + [CONTENT_BONUS.md](CONTENT_BONUS.md)) — up to +0.6
