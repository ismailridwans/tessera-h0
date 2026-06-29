"use client";

import { useCallback, useEffect, useState } from "react";

interface Sku {
  id: string;
  name: string;
  priceCents: number;
  shardCount: number;
  remaining: number;
  sold: number;
  total: number;
}

export default function Storefront() {
  const [skus, setSkus] = useState<Sku[] | null>(null);
  const [flash, setFlash] = useState<Record<string, { msg: string; good: boolean }>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/skus", { cache: "no-store" });
      const data = await res.json();
      setSkus(data.skus ?? []);
    } catch {
      /* transient */
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 1500);
    return () => clearInterval(t);
  }, [load]);

  async function buy(sku: Sku) {
    setBusy((b) => ({ ...b, [sku.id]: true }));
    setFlash((f) => ({ ...f, [sku.id]: { msg: "Reserving…", good: true } }));
    const idempotencyKey = crypto.randomUUID();
    const userId = `guest-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const r = await fetch("/api/reserve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ skuId: sku.id, userId, idempotencyKey }),
      });
      if (r.status === 409) {
        setFlash((f) => ({ ...f, [sku.id]: { msg: "Sold out — someone got the last one.", good: false } }));
        await load();
        return;
      }
      if (!r.ok) throw new Error();
      const hold = await r.json();
      const c = await fetch("/api/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ holdId: hold.holdId, paymentToken: "tok_demo" }),
      });
      if (!c.ok) throw new Error();
      setFlash((f) => ({ ...f, [sku.id]: { msg: "✓ Confirmed — it's yours.", good: true } }));
    } catch {
      setFlash((f) => ({ ...f, [sku.id]: { msg: "Could not complete. Try again.", good: false } }));
    } finally {
      setBusy((b) => ({ ...b, [sku.id]: false }));
      await load();
    }
  }

  const scarcestId =
    skus && skus.length
      ? [...skus].filter((s) => s.remaining > 0).sort((a, b) => a.remaining - b.remaining)[0]?.id
      : undefined;

  return (
    <div className="container">
      <section className="hero">
        <div className="eyebrow">
          <span className="dot" /> Live drop · Summer Tour
        </div>
        <h1 className="h1">
          The last seat goes to <span className="gradient-text">exactly one</span> buyer.
        </h1>
        <p className="lede">
          Open this page in a second window pinned to another region and race for the final ticket.
          One of you wins — instantly. Tessera never oversells, because correctness lives in the database.
        </p>
        <div className="trust">
          <span><b>Amazon Aurora DSQL</b> back end</span>
          <span>· strong consistency</span>
          <span>· multi-region active-active</span>
          <span>· zero locks</span>
        </div>
      </section>

      <div className="section-title">Tickets</div>
      <div className="grid">
        {skus === null &&
          Array.from({ length: 3 }).map((_, i) => (
            <div className="card product" key={i}>
              <div className="skeleton" style={{ height: 22, width: "70%" }} />
              <div className="skeleton" style={{ height: 30, width: 90 }} />
              <div className="skeleton" style={{ height: 7 }} />
              <div className="skeleton" style={{ height: 42 }} />
            </div>
          ))}

        {skus?.map((sku, i) => {
          const out = sku.remaining <= 0;
          const low = !out && sku.remaining <= 5;
          const pct = sku.total > 0 ? Math.round((sku.sold / sku.total) * 100) : 0;
          const featured = sku.id === scarcestId;
          return (
            <div
              className={`card product ${featured ? "spotlight" : ""}`}
              key={sku.id}
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="row between">
                <h3>{sku.name}</h3>
                {featured && !out && <span className="badge warn">Last few</span>}
                {out && <span className="badge bad">Sold out</span>}
              </div>

              <div className="price">
                ${(sku.priceCents / 100).toFixed(0)}
                <small>/ ticket</small>
              </div>

              <div>
                <div className={`bar ${out ? "out" : low ? "low" : ""}`}>
                  <i style={{ width: `${out ? 100 : pct}%` }} />
                </div>
                <div className="stockline" style={{ marginTop: 7 }}>
                  <span>
                    <b>{sku.remaining.toLocaleString()}</b> of {sku.total.toLocaleString()} left
                  </span>
                  <span className="mono">{sku.shardCount} shard{sku.shardCount > 1 ? "s" : ""}</span>
                </div>
              </div>

              <button className="btn block" onClick={() => buy(sku)} disabled={out || busy[sku.id]}>
                {busy[sku.id] ? "Working…" : out ? "Sold out" : "Buy now"}
              </button>
              <div className={`flash ${flash[sku.id]?.good ? "good" : "bad"}`}>{flash[sku.id]?.msg ?? ""}</div>
            </div>
          );
        })}

        {skus?.length === 0 && (
          <div className="card empty">
            No tickets yet. Run <span className="code">npm run db:migrate &amp;&amp; npm run db:seed</span>.
          </div>
        )}
      </div>
    </div>
  );
}
