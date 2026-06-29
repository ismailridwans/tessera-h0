# v0 prompts — regenerate the Tessera UI

The H0 stack centers on **v0**. These are the prompts used to scaffold each screen
in v0.app. After generating, the data layer (Aurora DSQL, reservation core, OCC
retries) is wired in by hand — v0 builds the front end; the engineering decisions
on the back end are what earn the Technical score. Pull generated components into
the repo with `npx shadcn@latest add <v0-block-url>`.

## Shared design direction (paste at the top of every prompt)

> Design system: dark-first, premium, Linear/Vercel-grade. Background near-black
> (#07080c) with subtle indigo/violet radial glows. Typeface: Geist Sans for UI,
> Geist Mono for numbers/IDs/code. One signature gradient: indigo #7c8bff →
> violet #a779ff, used sparingly on the logo, primary buttons, and key numbers.
> Surfaces are flat with 1px borders (#232838), 14px radii, soft shadows. Text:
> #eef1f8 primary, #aab3c9 secondary, #6f7891 muted. Semantic: green #3ddc97,
> red #ff6b81, amber #ffc24b. Tabular-nums for all counts. Smooth hover/press
> transitions, skeleton loading, `prefers-reduced-motion` support, focus-visible
> rings, fully responsive. Logo: a 2×2 grid of rounded tiles with exactly one
> filled with the gradient (tessellation = no gaps, no overlaps = no overselling).

---

## 1) Marketing landing (`/`)

> Build a landing page for "Tessera", a B2B "reservation-correctness as a service"
> API. Sticky translucent nav (logo + wordmark "Tessera" with "era" in the
> gradient; links Live demo / Integrity / Console; a pill showing "us-east-1" with
> a pulsing green live dot). Hero is two columns: left has an eyebrow "Reservation-
> correctness as a service", an 800-weight headline "Sell every unit exactly once.
> Anywhere. In real time." ("exactly once" in the gradient), a subhead about flash
> sales/ticket drops overselling, two CTAs ("Try the live demo", "See the proof"),
> and a metrics row (0 units oversold / 2,000+ concurrent buyers / 99.999% SLA / 4
> lines to integrate). Right column is a mac-style terminal card showing a 6-line
> TypeScript SDK snippet with syntax highlighting. Then: a "problem" spotlight
> card, a 3-up feature grid (multi-region strong consistency, exactly-once
> allocation, drop-in API & SDK), a 3-step "how it works" (Reserve → Pay →
> Confirm), a 4-row comparison table (Aurora DSQL vs Aurora PostgreSQL vs DynamoDB
> global tables), a 3-tier pricing section (Starter free / Growth usage-based,
> featured / Scale custom), and a centered gradient CTA band.

## 2) Live storefront (`/demo`)

> Build a ticket-drop storefront. Hero with a "Live drop" eyebrow (pulsing dot) and
> headline "The last seat goes to exactly one buyer." Below, a responsive grid of
> ticket cards. Each card: name, a big price, a thin progress bar showing sold vs
> total, a "{remaining} of {total} left" line plus a mono "{n} shards" chip, and a
> full-width gradient "Buy now" button with loading and success ("✓ Confirmed —
> it's yours") states. The scarcest in-stock card is visually spotlighted (glow
> border) with a "Last few" amber badge; sold-out cards show a red badge and a
> disabled button. Skeleton cards while loading. Poll the catalog every 1.5s.

## 3) Integrity dashboard (`/dashboard`)

> Build an admin "integrity dashboard". Hero: "Integrity dashboard", subhead
> emphasizing "Oversold units stays at zero". A prominent "Two-region race" card
> with a gradient button "Fire two buyers at the last unit"; on click it shows two
> result "lanes" (us-east-1, us-west-2) as a photo finish — the winner lane tinted
> green with a "🏁 WON" badge, the loser tinted red "sold out", plus an "integrity:
> ok" badge. Two rows of stat cards with animated counting numbers (Units sold,
> Units remaining, Active holds, Oversold units [green when 0, red otherwise];
> Txns committed, OCC conflicts, Auto-retries). An "Orders by region" section with
> horizontal gradient bars. A "Shard heat" section: per SKU, a grid of small square
> cells tinted by how full each shard is, with tooltips. Poll every 1s.

## 4) Tenant console (`/admin`)

> Build a SaaS admin console. Until an API key is entered, show a single "Connect"
> card with a key input. Once connected, a two-column layout: a left sidebar (tabs:
> Catalog, Orders, API keys, Webhooks, plus Disconnect) and a main content area.
> Catalog tab: create-event form + events table, and a create-SKU form (eventId,
> name, price¢, shards, units) + SKUs table with remaining/shards. Orders tab: a
> live-polling table (order id, amount, region) with a count badge. API keys tab: a
> "Mint key" button that reveals the new secret once with a copy button, and a table
> of keys (name, prefix, active/revoked badge, Revoke action). Webhooks tab: add-
> endpoint form revealing a signing secret once, and a table of endpoints. All
> actions call a REST API with `Authorization: Bearer <key>`.

---

## After generating in v0
1. Click **Deploy** in v0 to create the linked Vercel project.
2. Provision **Aurora DSQL** from the Vercel Marketplace and connect it (screenshot
   the Storage Configuration page — required for submission).
3. Replace v0's data hooks with the real endpoints in this repo
   (`/api/reserve`, `/api/confirm`, `/api/skus`, `/api/metrics`, `/api/demo/race`,
   `/api/v1/*`) backed by [db/reservations.ts](../db/reservations.ts).
4. Keep the deliberate data-model work (sharding, OCC retry, idempotency) — that is
   what v0 will not generate, and what the judges score.
