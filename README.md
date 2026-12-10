# Tessera

Tessera is a tenant-aware reservation platform for inventory that cannot be sold twice.
It combines a Next.js storefront and operations console with transactional stock control,
idempotent holds, payment confirmation, and signed webhooks.

The project is designed to run on Amazon Aurora DSQL for active-active, strongly consistent
writes, but it can also run locally with PGlite or a normal PostgreSQL database.

## What you can do

- Reserve and confirm seats or general-admission inventory.
- Prevent an SKU from going below zero when concurrent requests compete.
- Retry optimistic concurrency conflicts without distributed locks.
- Use API keys to isolate tenants and their catalog, orders, and webhooks.
- Inspect live inventory, hold activity, OCC conflicts, regions, and integrity checks.
- Run a multi-region race against the last remaining unit.
- Export or integrate the service through a versioned REST API and TypeScript SDK.

## Product surfaces

| Surface | Route | Use |
| --- | --- | --- |
| Landing page | `/` | Product overview |
| Storefront | `/demo` | Live stock and purchase simulation |
| Integrity dashboard | `/app/integrity` | Shards, OCC metrics, regions, and race |
| Seat map | `/app/seats` | Seat-level reservation view |
| Operations console | `/app/console` | Tenant setup and resources |

## Reservation flow

1. A caller supplies an SKU, user, and idempotency key.
2. Tessera creates a temporary hold against available inventory.
3. The checkout step confirms the hold and payment.
4. A confirmed order is stored and a signed webhook is queued.
5. Expired holds are released by the scheduled cleanup route.

The core write paths use an optimistic-concurrency retry and a guarded inventory decrement:

```sql
UPDATE inventory_shards
SET units_available = units_available - $1
WHERE shard_id = $2
  AND units_available >= $1;
```

Conflict responses receive `SQLSTATE 40001` handling, bounded retries, and jitter so that
contention does not turn into a synchronized retry storm.

## Data strategy

- **Sharded inventory:** A SKU is spread across several rows to reduce hot-row contention.
- **UUID identifiers:** Inserts do not depend on database sequences or cross-node coordination.
- **Idempotency:** Hold requests are protected by idempotency keys.
- **Application integrity:** Referential behavior is enforced in application transactions because
  DSQL does not provide all PostgreSQL foreign-key and trigger features.
- **Tenant boundaries:** API keys resolve a tenant for every public API operation.
- **Expiry discipline:** Cleanup work is processed in bounded chunks.

## API overview

Authenticated tenant operations accept an API key in the `Authorization` header:

```http
Authorization: Bearer tsk_...
```

| Operation | Route |
| --- | --- |
| Create a reservation | `POST /api/v1/reservations` |
| Confirm a reservation | `POST /api/v1/reservations/{holdId}/confirm` |
| Read inventory | `GET /api/v1/inventory/{skuId}` |
| Manage catalog events | `GET/POST /api/v1/events` |
| Manage SKUs | `GET/POST /api/v1/skus` |
| List orders | `GET /api/v1/orders` |
| Mint, list, or revoke keys | `GET/POST/DELETE /api/v1/keys` |
| Register webhooks | `GET/POST /api/v1/webhooks` |
| Test a webhook | `POST /api/v1/webhooks/{id}/test` |
| Health check | `GET /api/health` |

## TypeScript SDK

```ts
import { TesseraClient } from "./sdk";

const client = new TesseraClient({
  apiKey: process.env.TESSERA_API_KEY!,
  baseUrl: process.env.TESSERA_BASE_URL!,
});

const hold = await client.reserve({
  skuId,
  userId,
  idempotencyKey: crypto.randomUUID(),
});

const order = await client.confirm(hold.holdId, {
  paymentToken: "tok_demo",
});
```

Payments are provider-agnostic. The default adapter accepts `tok_demo` and deliberately rejects
`tok_fail`; the payment module can be replaced with a provider integration.

Webhook deliveries include an HMAC-SHA256 signature in `tessera-signature`. Delivery attempts
and response metadata are recorded by the platform.

## Run locally

### Option A: PGlite

PGlite provides an embedded PostgreSQL-compatible database and does not require Docker.

```bash
npm install
cp .env.example .env
# Set DATABASE_URL=pglite://./.tessera-pglite
npm run db:migrate
npm run db:seed
npm run dev
```

Open `http://localhost:3000`.

The seed command prints a demo API key for the operations console.

### Option B: Docker PostgreSQL

```bash
docker compose up -d db
```

Then add this value to `.env`:

```dotenv
DATABASE_URL=postgres://tessera:tessera@localhost:5432/tessera
```

Run the migration and seed commands, then start Next.js:

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

### Option C: Aurora DSQL

Configure the DSQL endpoint and AWS identity in `.env` or your deployment environment:

```dotenv
DSQL_ENDPOINT=your-dsql-endpoint
AWS_REGION=us-east-1
AWS_ROLE_ARN=arn:aws:iam::123456789012:role/your-vercel-role
CRON_SECRET=replace-me
```

For Vercel OIDC, the AWS role can be assumed at request time instead of storing access keys.

## Quality checks

Run the focused verification commands:

```bash
npm run typecheck
npm test
npm run build
```

Exercise the concurrency guarantee locally or against a deployed instance:

```bash
npm run loadtest -- 500

# Public API mode
TESSERA_API_KEY=tsk_... npm run loadtest -- 500
```

A successful run reports that every sold unit was available and that no oversold shard was
produced.

## Repository map

```text
app/                    Next.js pages and HTTP routes
components/             Shared shell, visual components, and UI primitives
db/                     Schema, clients, migrations, OCC, reservations, and metrics
lib/                    Authentication, tenant, catalog, payment, API, and webhook logic
sdk/index.ts            TypeScript API client
scripts/loadtest.ts     Concurrent purchase verification
tests/occ.test.ts       OCC retry tests
infra/main.tf           AWS Vercel OIDC infrastructure
docs/                   Demo, submission, architecture, and content material
```

## Deployment notes

- Build and deploy with Vercel.
- Provision the database and configure `DSQL_ENDPOINT`, `AWS_REGION`, and `AWS_ROLE_ARN`.
- Set `CRON_SECRET` for the hold-expiry schedule.
- Run migrations and seed data against the target database.
- Enable Fluid Compute and retain short-lived AWS credentials whenever possible.
- Keep active-active DSQL endpoints in the same supported AWS Region set for predictable demo
  behavior.

## Submission resources

The [docs](docs/) directory contains demo guidance, architecture sources, submission copy,
and supporting project material.
