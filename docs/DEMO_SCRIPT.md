# Tessera — 3-minute demo video script

Judges stop watching at **3:00**, so the runtime budget below is hard. The video
**must** (per the rules) explain the problem/who/why, show the app working, and
explain the AWS database used. This script does all three, front-loaded.

- **Format:** screen recording + voiceover. 1080p. No copyrighted music.
- **Upload:** YouTube, public (not unlisted).
- **Pre-roll setup:** run `npm run db:seed` right before recording so the
  "Front Row — Last Seat" SKU has exactly 1 unit. Keep a warm DB (hit `/api/health`
  once) so the first request isn't a cold start. Have two browser windows open,
  each with a different `NEXT_PUBLIC_REGION_LABEL` pill ("us-east-1" / "us-west-2").

---

| Time | On screen | Voiceover |
| --- | --- | --- |
| **0:00–0:18** | Title card: *"Tessera — every unit sold exactly once."* Cut to a news-style montage / headline mock: "Site oversold 1,200 tickets." | "When a drop goes live, thousands of buyers hit the same few inventory rows at once. Naive apps oversell the last seat, double-book the last room, and hand the same item to two people. It's the data-tier failure that costs real money in refunds, chargebacks, and trust." |
| **0:18–0:35** | Storefront `/demo`, two windows side by side, region pills visible. Point cursor at "Front Row — Last Seat · 1 left". | "This is Tessera. Two buyers — one in US-East, one in US-West — both want the *last* seat. Watch what happens when they click at the same instant." |
| **0:35–0:55** | Click **Buy now** in both windows simultaneously. One shows "✓ Confirmed", the other "Sold out". | "One wins. One gets a clean sold-out. No spinner, no double-sale, no overselling — and I didn't write a single distributed lock. The *database* guaranteed it." |
| **0:55–1:25** | Switch to `/app/integrity`. Click **⚡ "Fire two buyers at the last unit"**. Show the photo-finish: us-east-1 won / us-west-2 sold out, "integrity: ok". Point at **Oversold units = 0**. | "Here's the proof, automated. This race button fires two regions at the same unit server-side. Exactly one can win. Oversold units stays at zero — that's the invariant. This works because the back end is **Amazon Aurora DSQL**: serverless, multi-region, active-active writes with *strong consistency*. Two regions, one logical database, no eventual-consistency gap to exploit." |
| **1:25–2:00** | Show `db/schema.ts` (inventory_shards) then `db/reservations.ts` (the guarded UPDATE + OCC). Highlight `units_available >= $1` and the retry on `40001`. | "The deliberate part: inventory is **sharded** across rows, so a hot SKU doesn't become one hot row that DSQL's optimistic concurrency would reject in a storm. Each reservation is one transaction with a guard that can't go negative, and a retry-with-jitter on conflict. UUID keys, app-level referential integrity — every choice is shaped to DSQL's physics." |
| **2:00–2:25** | Terminal: `TESSERA_API_KEY=tsk_… npm run loadtest -- 2000`. Show "✅ PASS: N sold of N available. Never oversold." | "Now scale it: two thousand concurrent buyers through the public API. Every unit accounted for, never oversold, conflicts absorbed by automatic retries. This is the same code path external customers integrate." |
| **2:25–2:50** | `/app/console`: show SKUs, an API key, a webhook. Then the SDK snippet in the editor. | "Because Tessera is a B2B platform: an API-key-authenticated REST API, a TypeScript SDK, payments, and signed webhooks. Any commerce, ticketing, or travel company makes their drops oversell-proof in a few lines." |
| **2:50–3:00** | Architecture diagram, then logo + tagline. | "Front end on Vercel and v0. Correctness on Aurora DSQL. Every unit, exactly once, anywhere on Earth. That's Tessera." |

---

## Recording checklist
- [ ] `npm run db:seed` immediately before (resets the 1-unit last seat)
- [ ] Warm the DB: load `/api/health` once
- [ ] Two browsers, distinct region pills, zoomed enough to read
- [ ] Dashboard already open on a second tab for the race
- [ ] Terminal font large; pre-type the loadtest command
- [ ] Keep total ≤ 3:00; the database explanation is non-negotiable (it's a judged requirement)
