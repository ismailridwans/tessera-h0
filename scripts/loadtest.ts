import "dotenv/config";

/**
 * Concurrency proof. Fires N simultaneous buyers at the SAME limited SKU and
 * verifies the database never let us oversell.
 *
 * Usage:
 *   npm run loadtest                 # 200 buyers at the scarcest SKU
 *   npm run loadtest -- 1000 <skuId> # custom concurrency / target SKU
 *
 * Point it at your deployed app to prove it across regions:
 *   LOADTEST_BASE_URL=https://your-app.vercel.app npm run loadtest -- 2000
 */

const BASE = process.env.LOADTEST_BASE_URL ?? "http://localhost:3000";
// If a key is provided, drive the PUBLIC API (/api/v1, key-authenticated);
// otherwise drive the first-party storefront routes (/api/reserve).
const API_KEY = process.env.TESSERA_API_KEY ?? "";
const authHeaders: Record<string, string> = API_KEY ? { authorization: `Bearer ${API_KEY}` } : {};

async function main() {
  const concurrency = Number(process.argv[2] ?? 200);
  let skuId = process.argv[3];

  const catalog = await (await fetch(`${BASE}/api/skus`)).json();
  const skus: { id: string; name: string; remaining: number }[] = catalog.skus ?? [];
  if (skus.length === 0) {
    console.error("No SKUs found. Run db:migrate && db:seed first.");
    process.exit(1);
  }

  const target = skuId
    ? skus.find((s) => s.id === skuId)
    : skus.filter((s) => s.remaining > 0).sort((a, b) => a.remaining - b.remaining)[0];
  if (!target) {
    console.error("Target SKU not found or already sold out.");
    process.exit(1);
  }
  skuId = target.id;

  console.log(`\nTarget : ${target.name}`);
  console.log(`Stock  : ${target.remaining} units available`);
  console.log(`Firing : ${concurrency} concurrent buyers at ${BASE}\n`);

  const started = Date.now();
  const results = await Promise.all(
    Array.from({ length: concurrency }, (_, i) => buyOnce(skuId!, i)),
  );
  const elapsed = Date.now() - started;

  const confirmed = results.filter((r) => r === "confirmed").length;
  const soldOut = results.filter((r) => r === "soldout").length;
  const errors = results.filter((r) => r === "error").length;

  console.log("─".repeat(48));
  console.log(`Confirmed orders : ${confirmed}`);
  console.log(`Sold-out replies : ${soldOut}`);
  console.log(`Errors           : ${errors}`);
  console.log(`Elapsed          : ${elapsed} ms  (${Math.round((concurrency / elapsed) * 1000)} req/s)`);

  const metrics = await (await fetch(`${BASE}/api/metrics`)).json();
  const oversold = metrics?.totals?.oversoldShards ?? "?";
  console.log("─".repeat(48));
  console.log(`Oversold units (must be 0): ${oversold}`);

  const overSelling = confirmed > target.remaining || oversold !== 0;
  if (overSelling) {
    console.error(`\n❌ FAIL: oversold. Confirmed ${confirmed} > stock ${target.remaining}, oversold=${oversold}`);
    process.exit(1);
  }
  console.log(`\n✅ PASS: ${confirmed} sold of ${target.remaining} available. Never oversold.\n`);
}

async function buyOnce(skuId: string, i: number): Promise<"confirmed" | "soldout" | "error"> {
  try {
    const idempotencyKey = `lt-${Date.now()}-${i}-${Math.random().toString(36).slice(2)}`;
    const reserveUrl = API_KEY ? `${BASE}/api/v1/reservations` : `${BASE}/api/reserve`;
    const r = await fetch(reserveUrl, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders },
      body: JSON.stringify({ skuId, userId: `lt-${i}`, idempotencyKey }),
    });
    if (r.status === 409) return "soldout";
    if (!r.ok) return "error";
    const hold = await r.json();
    const confirmUrl = API_KEY
      ? `${BASE}/api/v1/reservations/${hold.holdId}/confirm`
      : `${BASE}/api/confirm`;
    const c = await fetch(confirmUrl, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders },
      body: JSON.stringify({ holdId: hold.holdId, paymentToken: "tok_demo" }),
    });
    return c.ok ? "confirmed" : "error";
  } catch {
    return "error";
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
