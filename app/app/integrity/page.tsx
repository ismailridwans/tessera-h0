"use client";

import { useCallback, useEffect, useState } from "react";
import { Stat } from "@/components/ui";

interface Snapshot {
  skus: {
    skuId: string;
    name: string;
    shardCount: number;
    unitsRemaining: number;
    unitsSold: number;
    shards: { shardNo: number; unitsAvailable: number }[];
  }[];
  totals: { unitsRemaining: number; unitsSold: number; activeHolds: number; oversoldShards: number };
  occ: { committed: number; conflicts: number; retries: number };
  ordersByRegion: { region: string; orders: number }[];
}

interface RaceResult {
  contestants: { region: string; result: "won" | "sold_out" | "error" }[];
  winners: number;
  integrity: "ok" | "VIOLATION";
}

interface ActivityItem {
  id: string;
  skuName: string;
  amountCents: number;
  region: string | null;
  createdAt: string;
}

export default function Dashboard() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [race, setRace] = useState<RaceResult | null>(null);
  const [racing, setRacing] = useState(false);
  const [activity, setActivity] = useState<ActivityItem[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/metrics", { cache: "no-store" });
      setSnap(await res.json());
    } catch {
      /* transient */
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 1000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const loadActivity = async () => {
      try {
        const r = await fetch("/api/activity", { cache: "no-store" });
        const d = await r.json();
        setActivity(d.activity ?? []);
      } catch {
        /* transient */
      }
    };
    loadActivity();
    const t = setInterval(loadActivity, 1500);
    return () => clearInterval(t);
  }, []);

  async function runRace() {
    setRacing(true);
    setRace(null);
    try {
      const cat = await (await fetch("/api/skus", { cache: "no-store" })).json();
      const skus: { id: string; remaining: number }[] = cat.skus ?? [];
      const target =
        skus.filter((s) => s.remaining > 0).sort((a, b) => a.remaining - b.remaining)[0] ?? skus[0];
      if (!target) {
        setRace({ contestants: [], winners: 0, integrity: "ok" });
        return;
      }
      const res = await fetch("/api/demo/race", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ skuId: target.id, regions: ["us-east-1", "us-west-2"] }),
      });
      setRace(await res.json());
    } catch {
      /* transient */
    } finally {
      setRacing(false);
      await load();
    }
  }

  const maxRegion = Math.max(1, ...(snap?.ordersByRegion ?? []).map((r) => r.orders));

  return (
    <div className="container">
      <section className="hero" style={{ paddingBottom: 16 }}>
        <div className="eyebrow"><span className="dot" /> Live · updates every second</div>
        <h1 className="h1" style={{ fontSize: "clamp(26px,4vw,38px)" }}>Integrity dashboard</h1>
        <p className="lede">
          Proof of correctness in real time. <b style={{ color: "var(--text)" }}>Oversold units stays at zero</b> no
          matter how hard you push it — that is the database guarantee. Conflicts are absorbed by automatic retries.
        </p>
      </section>

      {/* Two-region race */}
      <div className="card race-card" style={{ marginBottom: 18 }}>
        <div className="row between wrap">
          <div className="col" style={{ gap: 4 }}>
            <b style={{ fontSize: 16 }}>⚡ Two-region race</b>
            <span className="muted" style={{ fontSize: 13 }}>
              Fires us-east-1 and us-west-2 at the scarcest ticket simultaneously. Exactly one can win.
            </span>
          </div>
          <button className="btn" onClick={runRace} disabled={racing}>
            {racing ? "Racing…" : "Fire two buyers at the last unit"}
          </button>
        </div>

        {race && race.contestants.length > 0 && (
          <div className="lanes">
            {race.contestants.map((c) => (
              <div key={c.region} className={`lane ${c.result === "won" ? "win" : "lose"}`}>
                <span className="reg runner">
                  <span className="mono">{c.region}</span>
                </span>
                <span className="finish" />
                <span className={`badge ${c.result === "won" ? "good" : "bad"}`}>
                  {c.result === "won" ? "🏁 WON" : c.result === "sold_out" ? "sold out" : "error"}
                </span>
              </div>
            ))}
            <div className="row" style={{ marginTop: 2 }}>
              <span className={`badge ${race.integrity === "ok" ? "good" : "bad"}`}>
                integrity: {race.integrity}
              </span>
              <span className="muted" style={{ fontSize: 13 }}>
                {race.winners} winner{race.winners === 1 ? "" : "s"} — exactly one is correct.
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="stats" style={{ marginBottom: 14 }}>
        <Stat k="Units sold" value={snap?.totals.unitsSold} />
        <Stat k="Units remaining" value={snap?.totals.unitsRemaining} />
        <Stat k="Active holds" value={snap?.totals.activeHolds} />
        <Stat
          k="Oversold units"
          value={snap?.totals.oversoldShards}
          tone={snap && snap.totals.oversoldShards === 0 ? "ok" : "alert"}
        />
      </div>
      <div className="stats">
        <Stat k="Txns committed" value={snap?.occ.committed} />
        <Stat k="OCC conflicts" value={snap?.occ.conflicts} />
        <Stat k="Auto-retries" value={snap?.occ.retries} />
      </div>

      <div className="section-title">Live sales · streaming in real time</div>
      <div className="card">
        {activity.length === 0 ? (
          <div className="empty">No sales yet — buy a ticket on the storefront or hit the race above.</div>
        ) : (
          <div className="feed">
            {activity.map((a) => (
              <div className="feed-row" key={a.id}>
                <div className="feed-left">
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--accent)", flexShrink: 0 }} />
                  <span className="feed-name">{a.skuName}</span>
                </div>
                <div className="feed-right">
                  <span className="mono" style={{ color: "var(--text-3)", fontSize: 12 }}>{a.region ?? "—"}</span>
                  <span className="feed-amt">${(a.amountCents / 100).toFixed(0)}</span>
                  <span className="feed-time">{ago(a.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="section-title">Orders by region · where the write landed</div>
      <div className="card stack">
        {(snap?.ordersByRegion ?? []).map((r) => (
          <div key={r.region} className="row" style={{ gap: 14 }}>
            <span className="mono" style={{ width: 110, color: "var(--text-2)", fontSize: 13 }}>{r.region}</span>
            <div className="bar" style={{ flex: 1 }}>
              <i style={{ width: `${(r.orders / maxRegion) * 100}%` }} />
            </div>
            <b className="mono" style={{ width: 50, textAlign: "right" }}>{r.orders}</b>
          </div>
        ))}
        {(!snap || snap.ordersByRegion.length === 0) && <div className="empty">No orders yet — run the race or the load test.</div>}
      </div>

      <div className="section-title">Shard heat · how units spread to avoid hot rows</div>
      <div className="stack">
        {(snap?.skus ?? []).map((s) => (
          <div className="card" key={s.skuId}>
            <div className="row between">
              <b>{s.name}</b>
              <span className="muted" style={{ fontSize: 13 }}>
                {s.unitsRemaining.toLocaleString()} left · {s.unitsSold.toLocaleString()} sold · {s.shardCount} shards
              </span>
            </div>
            <div className="heat">
              {s.shards.map((sh) => (
                <div
                  key={sh.shardNo}
                  className={`cell ${sh.unitsAvailable < 0 ? "empty" : ""}`}
                  title={`shard ${sh.shardNo}: ${sh.unitsAvailable} units`}
                  style={
                    sh.unitsAvailable >= 0
                      ? { background: heatColor(sh.unitsAvailable, s.shards) }
                      : undefined
                  }
                >
                  {sh.unitsAvailable}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ago(iso: string): string {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

/** Tint a shard cell by how full it is relative to the SKU's busiest shard. */
function heatColor(units: number, shards: { unitsAvailable: number }[]): string {
  const max = Math.max(1, ...shards.map((s) => s.unitsAvailable));
  const t = Math.max(0, Math.min(1, units / max));
  const alpha = 0.1 + t * 0.32;
  return `rgba(124, 139, 255, ${alpha.toFixed(3)})`;
}
