"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

interface Seat {
  id: string;
  section: string;
  rowLabel: string;
  seatNo: number;
  label: string;
  priceCents: number;
  status: "available" | "held" | "sold";
}

const SECTION_ORDER = ["Orchestra", "Balcony"];

export default function Seats() {
  const [skuName, setSkuName] = useState<string | null>(null);
  const [seats, setSeats] = useState<Seat[] | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ msg: string; good: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/seats", { cache: "no-store" });
      const d = await r.json();
      setSkuName(d.skuName ?? null);
      setSeats(d.seats ?? []);
    } catch {
      /* transient */
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 1500);
    return () => clearInterval(t);
  }, [load]);

  async function buy(seat: Seat) {
    if (seat.status !== "available" || buyingId) return;
    setBuyingId(seat.id);
    setFlash({ msg: `Reserving ${seat.section} ${seat.label}…`, good: true });
    try {
      const r = await fetch("/api/seats/reserve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seatId: seat.id }),
      });
      if (r.status === 409) {
        setFlash({ msg: `Someone just grabbed ${seat.label}. Pick another.`, good: false });
        await load();
        return;
      }
      if (!r.ok) throw new Error();
      const hold = await r.json();
      const c = await fetch("/api/seats/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seatId: seat.id, holdId: hold.holdId, paymentToken: "tok_demo" }),
      });
      if (!c.ok) throw new Error();
      setFlash({ msg: `✓ ${seat.section} ${seat.label} is yours — $${(seat.priceCents / 100).toFixed(0)}.`, good: true });
    } catch {
      setFlash({ msg: "Could not complete. Try another seat.", good: false });
    } finally {
      setBuyingId(null);
      await load();
    }
  }

  const sections = useMemo(() => {
    if (!seats) return [];
    const bySection = new Map<string, Map<string, Seat[]>>();
    for (const s of seats) {
      const rows = bySection.get(s.section) ?? new Map<string, Seat[]>();
      const row = rows.get(s.rowLabel) ?? [];
      row.push(s);
      rows.set(s.rowLabel, row);
      bySection.set(s.section, rows);
    }
    return [...bySection.entries()]
      .sort((a, b) => {
        const ia = SECTION_ORDER.indexOf(a[0]);
        const ib = SECTION_ORDER.indexOf(b[0]);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      })
      .map(([name, rows]) => ({
        name,
        priceCents: [...rows.values()][0]?.[0]?.priceCents ?? 0,
        rows: [...rows.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      }));
  }, [seats]);

  const available = seats?.filter((s) => s.status === "available").length ?? 0;
  const total = seats?.length ?? 0;

  return (
    <div className="container">
      <section className="hero" style={{ paddingBottom: 16 }}>
        <div className="eyebrow"><span className="dot" /> Reserved seating · one row per seat</div>
        <h1 className="h1">Pick your <span className="gradient-text">exact</span> seat.</h1>
        <p className="lede">
          {skuName ?? "Reserved Seating"} — each seat is its own database row. Two people can never land the
          same seat. Open a second window and try to grab one out from under yourself.
        </p>
        <div className="trust">
          <span><b>{available.toLocaleString()}</b> of {total.toLocaleString()} seats open</span>
          <span>· click a seat to buy instantly</span>
        </div>
      </section>

      <div className={`flash ${flash?.good ? "good" : "bad"}`} style={{ minHeight: 22, marginBottom: 14 }}>
        {flash?.msg ?? ""}
      </div>

      <div className="card">
        <div className="stage">Stage</div>

        {seats === null && <div className="empty">Loading seat map…</div>}

        {sections.map((sec) => (
          <div className="seat-section" key={sec.name}>
            <h3>
              {sec.name}
              <span className="badge neutral">${(sec.priceCents / 100).toFixed(0)}</span>
            </h3>
            {sec.rows.map(([rowLabel, rowSeats]) => (
              <div className="seat-row" key={rowLabel}>
                <span className="rl">{rowLabel}</span>
                {rowSeats.map((s) => (
                  <button
                    key={s.id}
                    className={`seat ${buyingId === s.id ? "buying" : s.status}`}
                    disabled={s.status !== "available" || !!buyingId}
                    onClick={() => buy(s)}
                    title={`${sec.name} ${s.label} · $${(s.priceCents / 100).toFixed(0)} · ${s.status}`}
                  >
                    {s.seatNo}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ))}

        <div className="seat-legend" style={{ marginTop: 8 }}>
          <span><i className="seat-key" style={{ background: "var(--surface-2)" }} /> Available</span>
          <span><i className="seat-key" style={{ background: "var(--warn-dim)", borderColor: "rgba(255,194,75,.4)" }} /> Held</span>
          <span><i className="seat-key" style={{ background: "var(--bad-dim)", borderColor: "rgba(255,107,129,.35)" }} /> Sold</span>
        </div>
      </div>
    </div>
  );
}
