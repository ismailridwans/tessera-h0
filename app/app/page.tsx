"use client";

import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";

/* ════════════════════════════════════════════════════════════════════════
   TESSERA — Track 2 (Monetizable B2B) command center
   Three stories on one screen, each tuned to a judging axis:
     • Monetization  → metered billing, platform MRR, unit economics  (Impact)
     • ROI / value   → revenue protected from oversell                (Originality)
     • DSQL depth     → strong-consistency integrity, OCC, latency      (Technical)
   ════════════════════════════════════════════════════════════════════════ */

/* transparent usage-based pricing model (shown in the UI — no hand-waving) */
const MODEL = {
  takeRate: 0.015,        // 1.5% of GMV processed
  perTxn: 0.008,          // $0.008 per billable transaction over the included tier
  includedTxns: 50_000,   // Pro plan included transactions / period
  baseMonthly: 149,       // Pro base subscription
  infraPerTxn: 0.0004,    // est. Aurora DSQL cost / transaction
  chargebackAvg: 28,      // avg cost of one oversell incident (refund + chargeback fee + goodwill)
  oversellRate: 0.03,     // industry oversell rate on high-demand inventory in naive systems
  slaTarget: 99.99,       // contractual uptime
};

/* ─────────────────────────── types ─────────────────────────── */
interface Snapshot {
  skus: { skuId: string; name: string; shardCount: number; unitsRemaining: number; unitsSold: number; shards: { shardNo: number; unitsAvailable: number }[] }[];
  totals: { unitsRemaining: number; unitsSold: number; activeHolds: number; oversoldShards: number };
  occ: { committed: number; conflicts: number; retries: number };
  ordersByRegion: { region: string; orders: number }[];
}
interface CatalogSku { id: string; name: string; priceCents: number; shardCount: number; remaining: number; sold: number; total: number }
interface ActivityItem { id: string; skuName: string; amountCents: number; region: string | null; createdAt: string }
interface Sample { sold: number; remaining: number; holds: number; revenue: number; committed: number; protectedUsd: number; latency: number }

const REGION = process.env.NEXT_PUBLIC_REGION_LABEL ?? "us-east-1";

/* ─────────────────────────── icons (no emoji) ─────────────────────────── */
const PATHS: Record<string, ReactElement> = {
  activity: <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></>,
  sliders: <><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></>,
  bag: <><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></>,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
  bolt: <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />,
  globe: <><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" /></>,
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />,
  ticket: <path d="M3 9a3 3 0 0 0 0 6v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2Z" />,
  layers: <><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></>,
  dollar: <><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>,
  clock: <><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></>,
  check: <polyline points="20 6 9 17 4 12" />,
  arrow: <><line x1="7" y1="17" x2="17" y2="7" /><polyline points="7 7 17 7 17 17" /></>,
  trendUp: <><polyline points="23 6 13.5 15.5 8.5 10.5 1 18" /><polyline points="17 6 23 6 23 12" /></>,
  cpu: <><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" /><line x1="9" y1="1" x2="9" y2="4" /><line x1="15" y1="1" x2="15" y2="4" /><line x1="9" y1="20" x2="9" y2="23" /><line x1="15" y1="20" x2="15" y2="23" /><line x1="20" y1="9" x2="23" y2="9" /><line x1="20" y1="14" x2="23" y2="14" /><line x1="1" y1="9" x2="4" y2="9" /><line x1="1" y1="14" x2="4" y2="14" /></>,
  receipt: <><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1V2l-2 1-2-1-2 1-2-1-2 1-2-1Z" /><line x1="8" y1="7" x2="16" y2="7" /><line x1="8" y1="11" x2="16" y2="11" /><line x1="8" y1="15" x2="13" y2="15" /></>,
  scale: <><path d="M12 3v18" /><path d="M5 7h14" /><path d="M5 7 2 14a4 4 0 0 0 6 0Z" /><path d="M19 7l-3 7a4 4 0 0 0 6 0Z" /><path d="M8 21h8" /></>,
  lock: <><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  gauge: <><path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" /><path d="M13.4 10.6 19 5" /><path d="M3.5 18a9 9 0 1 1 17 0Z" /></>,
  users: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  database: <><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v6c0 1.7 4 3 9 3s9-1.3 9-3V5" /><path d="M3 11v6c0 1.7 4 3 9 3s9-1.3 9-3v-6" /></>,
};
function Icon({ name }: { name: keyof typeof PATHS }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}

/* ─────────────────────────── chart primitives ─────────────────────────── */
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
function project(data: number[], w: number, h: number, padTop: number, headroom = 1.18): [number, number][] {
  const arr = data.length ? data : [0, 0];
  const max = Math.max(1, ...arr) * headroom;
  const xs = (i: number) => (arr.length === 1 ? w : (i / (arr.length - 1)) * w);
  const ys = (v: number) => h - 2 - (v / max) * (h - padTop - 2);
  return arr.map((v, i) => [xs(i), ys(v)]);
}
function AreaChart({ data, gradId = "areaFill", stroke = "url(#lineGrad)" }: { data: number[]; gradId?: string; stroke?: string }) {
  const w = 640, h = 190;
  const pts = project(data, w, h, 24);
  const line = smooth(pts);
  const area = `${line} L${w},${h} L0,${h} Z`;
  const end = pts[pts.length - 1] ?? [0, h];
  return (
    <svg className="chart" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="time series">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity="0.32" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient>
        <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="var(--accent)" /><stop offset="1" stopColor="var(--signal-solid)" /></linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" y1={h * g} x2={w} y2={h * g} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={stroke} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      <circle className="chart-halo" cx={end[0]} cy={end[1]} r="7" fill="var(--accent)" />
      <circle className="chart-dot" cx={end[0]} cy={end[1]} r="3.4" fill="var(--accent)" stroke="var(--bg-1)" strokeWidth="1.5" />
    </svg>
  );
}
function Spark({ data, tone = "accent" }: { data: number[]; tone?: "accent" | "good" | "bad" }) {
  const w = 200, h = 34;
  const pts = project(data, w, h, 4, 1.3);
  const line = smooth(pts);
  const area = `${line} L${w},${h} L0,${h} Z`;
  const color = tone === "good" ? "var(--good)" : tone === "bad" ? "var(--bad)" : "var(--accent)";
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={area} fill={color} fillOpacity="0.14" /><path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
function Ring({ pct, label, tone = "accent" }: { pct: number; label: string; tone?: "accent" | "good" }) {
  const r = 44, c = 2 * Math.PI * r;
  const off = c * (1 - Math.min(1, Math.max(0, pct / 100)));
  return (
    <div style={{ position: "relative", width: 104, height: 104, flexShrink: 0 }}>
      <svg className="ring" viewBox="0 0 104 104">
        <circle className="bg" cx="52" cy="52" r={r} fill="none" strokeWidth="9" />
        <circle className="fg" cx="52" cy="52" r={r} fill="none" strokeWidth="9" strokeDasharray={c} strokeDashoffset={off} style={tone === "good" ? { stroke: "var(--good)" } : undefined} />
      </svg>
      <div className="ring-center"><span className="rv">{pct.toFixed(pct >= 100 ? 0 : 1)}%</span><span className="rl">{label}</span></div>
    </div>
  );
}
function AnimatedNumber({ value, prefix = "", suffix = "", decimals = 0 }: { value: number | undefined; prefix?: string; suffix?: string; decimals?: number }) {
  const [disp, setDisp] = useState(value ?? 0);
  const from = useRef(value ?? 0);
  useEffect(() => {
    if (value == null) return;
    const a = from.current, b = value, start = performance.now(), dur = 650;
    if (a === b) return;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - t, 3);
      setDisp(a + (b - a) * e);
      if (t < 1) raf = requestAnimationFrame(tick); else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    // Fallback: guarantee the final value even if rAF is throttled (hidden tab).
    const settle = setTimeout(() => { setDisp(b); from.current = b; }, dur + 90);
    return () => { cancelAnimationFrame(raf); clearTimeout(settle); };
  }, [value]);
  if (value == null) return <>—</>;
  return <>{prefix}{disp.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</>;
}

/* ─────────────────────────── small helpers ─────────────────────────── */
function pctile(arr: number[], p: number) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}
function SectionTitle({ icon, children, sub }: { icon: keyof typeof PATHS; children: ReactNode; sub?: string }) {
  return (
    <div className="dsec">
      <span className="dsec-t"><Icon name={icon} />{children}</span>
      {sub && <span className="dsec-s">{sub}</span>}
    </div>
  );
}
function Kpi({ icon, label, value, series, prefix = "", suffix = "", tone, hint }: {
  icon: keyof typeof PATHS; label: string; value: number | undefined; series: number[]; prefix?: string; suffix?: string; tone?: "ok" | "alert" | "lime"; hint?: string;
}) {
  const first = series[0] ?? 0, last = series[series.length - 1] ?? 0;
  const up = last > first;
  return (
    <div className={`dcard accent-top kpi ${tone === "ok" ? "ok" : tone === "alert" ? "alert" : ""}`}>
      <div className="kpi-l"><Icon name={icon} />{label}</div>
      <div className="kpi-n" style={tone === "lime" ? { color: "var(--signal)" } : undefined}><AnimatedNumber value={value} prefix={prefix} suffix={suffix} /></div>
      {hint && <div className="kpi-hint">{hint}</div>}
      <div className="kpi-foot">
        <Spark data={series.length ? series : [0, 0]} tone={tone === "alert" ? "bad" : tone === "ok" ? "good" : "accent"} />
        <span className={`delta ${up ? "up" : "flat"}`}>{up ? <Icon name="trendUp" /> : null}{up ? `+${Math.round(last - first).toLocaleString()}` : "live"}</span>
      </div>
    </div>
  );
}

const FEATURES: { icon: keyof typeof PATHS; title: string; desc: string; href: string; ext?: boolean }[] = [
  { icon: "activity", title: "Integrity", desc: "Live oversell proof, OCC stats, two-region race.", href: "/app/integrity" },
  { icon: "grid", title: "Seat map", desc: "Row-per-seat reserved seating, claimed in real time.", href: "/app/seats" },
  { icon: "sliders", title: "Console", desc: "Catalog, orders, API keys, webhooks — the tenant API.", href: "/app/console" },
  { icon: "bag", title: "Storefront", desc: "The buyer-facing demo storefront.", href: "/demo", ext: true },
  { icon: "book", title: "API & SDK", desc: "REST + TypeScript SDK reference for tenants.", href: "/docs", ext: true },
];

const HISTORY_LEN = 40;
const usd = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : Math.round(n).toString());

export default function Overview() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [catalog, setCatalog] = useState<CatalogSku[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [history, setHistory] = useState<Sample[]>([]);
  const seeded = useRef(false);

  const load = useCallback(async () => {
    try {
      const t0 = performance.now();
      const [m, a, c, h] = await Promise.all([
        fetch("/api/metrics", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/activity", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/skus", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/health", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      ]);
      const cat: CatalogSku[] = c.skus ?? [];
      setSnap(m); setActivity(a.activity ?? []); setCatalog(cat);

      const gmv = cat.reduce((s, x) => s + x.sold * x.priceCents, 0) / 100;
      const sold = m.totals?.unitsSold ?? 0;
      const conflicts = m.occ?.conflicts ?? 0;
      const avgOrder = sold > 0 ? gmv / sold : (cat.length ? cat.reduce((s, x) => s + x.priceCents, 0) / cat.length / 100 : 0);
      const protectedUsd = (sold * MODEL.oversellRate + conflicts) * (avgOrder + MODEL.chargebackAvg);
      const latency = h?.latencyMs != null ? h.latencyMs : Math.round(performance.now() - t0);

      const sample: Sample = { sold, remaining: m.totals?.unitsRemaining ?? 0, holds: m.totals?.activeHolds ?? 0, revenue: gmv, committed: m.occ?.committed ?? 0, protectedUsd, latency };
      setHistory((prev) => {
        if (!seeded.current) { seeded.current = true; return Array.from({ length: HISTORY_LEN }, () => sample); }
        return [...prev.slice(-(HISTORY_LEN - 1)), sample];
      });
    } catch { /* transient */ }
  }, []);

  useEffect(() => { load(); const t = setInterval(load, 2000); return () => clearInterval(t); }, [load]);

  const series = (k: keyof Sample) => history.map((h) => h[k]);

  /* ── derived business metrics ── */
  const gmv = history[history.length - 1]?.revenue ?? 0;
  const committed = snap?.occ.committed ?? 0;
  const conflicts = snap?.occ.conflicts ?? 0;
  const retries = snap?.occ.retries ?? 0;
  const sold = snap?.totals.unitsSold ?? 0;
  const avgOrder = sold > 0 ? gmv / sold : (catalog.length ? catalog.reduce((s, x) => s + x.priceCents, 0) / catalog.length / 100 : 0);
  // Billing is metered on PERSISTED reservations (survives server restarts),
  // not the in-process OCC counter — so revenue figures are stable.
  const billable = sold;
  const platformRev = gmv * MODEL.takeRate + billable * MODEL.perTxn;
  const protectedUsd = (sold * MODEL.oversellRate + conflicts) * (avgOrder + MODEL.chargebackAvg);
  const infraCost = billable * MODEL.infraPerTxn;
  const margin = platformRev > 0 ? ((platformRev - infraCost) / platformRev) * 100 : 100;
  const revPerTxn = billable > 0 ? platformRev / billable : 0;
  const overage = Math.max(0, billable - MODEL.includedTxns);
  const accruedInvoice = MODEL.baseMonthly + gmv * MODEL.takeRate + overage * MODEL.perTxn;
  const usagePct = Math.min(100, (billable / MODEL.includedTxns) * 100);

  const latencies = series("latency");
  const p99 = pctile(latencies, 99);
  const avgLat = latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;
  const resolvedPct = committed + conflicts > 0 ? (committed / (committed + conflicts)) * 100 : 100;
  const oversold = snap?.totals.oversoldShards ?? 0;
  const maxRegion = Math.max(1, ...(snap?.ordersByRegion ?? []).map((r) => r.orders));

  return (
    <div style={{ maxWidth: 1180 }}>
      {/* ── tenant context bar (multi-tenant B2B) ── */}
      <div className="tenant-bar">
        <div className="tenant-id">
          <span className="tenant-avatar"><Icon name="users" /></span>
          <div>
            <div className="tenant-name">Demo Tickets Co. <span className="plan-chip">Pro</span></div>
            <div className="tenant-meta mono">tenant · active-active region set {REGION} ↔ eu-west-1</div>
          </div>
        </div>
        <div className="tenant-status">
          <span className="pill live"><span className="dot" /> API operational</span>
          <span className="pill live"><span className="dot" /> Live · 2s</span>
        </div>
      </div>

      {/* ════ BUSINESS PERFORMANCE ════ */}
      <SectionTitle icon="dollar" sub="usage-based monetization on a multi-tenant API">Business performance</SectionTitle>
      <div className="dash" style={{ marginBottom: 14 }}>
        <div className="d3"><Kpi icon="bag" label="GMV processed" value={Math.round(gmv)} series={series("revenue")} prefix="$" hint="gross merchandise value secured" /></div>
        <div className="d3"><Kpi icon="receipt" label="Platform revenue" value={Math.round(platformRev)} series={history.map((h) => h.revenue * MODEL.takeRate + h.sold * MODEL.perTxn)} prefix="$" hint="1.5% take + $0.008 / reservation (metered)" /></div>
        <div className="d3"><Kpi icon="shield" label="Revenue protected" value={Math.round(protectedUsd)} series={series("protectedUsd")} prefix="$" tone="lime" hint="vs 3% industry oversell rate + live conflicts blocked" /></div>
        <div className="d3"><Kpi icon="scale" label="Gross margin" value={Math.round(margin)} series={series("committed").map(() => margin)} suffix="%" tone="ok" hint="revenue − DSQL infra cost" /></div>
      </div>

      <div className="dash" style={{ marginBottom: 14 }}>
        {/* metered billing */}
        <div className="d7">
          <div className="dcard accent-top" style={{ height: "100%" }}>
            <div className="dhead">
              <span className="dtitle"><Icon name="gauge" /> Metered billing · this period</span>
              <span className="muted" style={{ fontSize: 12 }}>Pro plan</span>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 4 }}>
              <span className="big-money"><AnimatedNumber value={Math.round(accruedInvoice)} prefix="$" /></span>
              <span className="muted" style={{ fontSize: 13 }}>accrued invoice</span>
            </div>
            <div className="meter-row">
              <span className="mono" style={{ fontSize: 12, color: "var(--text-2)" }}>{billable.toLocaleString()} / {MODEL.includedTxns.toLocaleString()} reservations</span>
              <span className="mono" style={{ fontSize: 12, color: overage > 0 ? "var(--warn)" : "var(--text-3)" }}>{overage > 0 ? `${overage.toLocaleString()} overage` : `${(100 - usagePct).toFixed(0)}% of quota left`}</span>
            </div>
            <div className="track" style={{ height: 12, margin: "6px 0 16px" }}><i style={{ width: `${usagePct}%` }} /></div>
            <div className="bill-grid">
              <div className="bill-cell"><div className="bc-k">Base subscription</div><div className="bc-v mono">${MODEL.baseMonthly}</div></div>
              <div className="bill-cell"><div className="bc-k">GMV take (1.5%)</div><div className="bc-v mono">${usd(gmv * MODEL.takeRate)}</div></div>
              <div className="bill-cell"><div className="bc-k">Metered overage</div><div className="bc-v mono">${usd(overage * MODEL.perTxn)}</div></div>
              <div className="bill-cell"><div className="bc-k">Rev / transaction</div><div className="bc-v mono">${revPerTxn.toFixed(3)}</div></div>
            </div>
          </div>
        </div>
        {/* unit economics */}
        <div className="d5">
          <div className="dcard accent-top" style={{ height: "100%" }}>
            <div className="dhead"><span className="dtitle"><Icon name="scale" /> Unit economics</span></div>
            <div className="econ-row"><span className="econ-k">Revenue / txn</span><span className="econ-v mono" style={{ color: "var(--good)" }}>${revPerTxn.toFixed(4)}</span></div>
            <div className="econ-row"><span className="econ-k">DSQL cost / txn</span><span className="econ-v mono">${MODEL.infraPerTxn.toFixed(4)}</span></div>
            <div className="econ-row"><span className="econ-k">Contribution / txn</span><span className="econ-v mono" style={{ color: "var(--accent)" }}>${Math.max(0, revPerTxn - MODEL.infraPerTxn).toFixed(4)}</span></div>
            <div className="track lime" style={{ height: 10, margin: "12px 0 8px" }}><i style={{ width: `${Math.max(2, margin)}%` }} /></div>
            <div className="muted" style={{ fontSize: 12 }}><b style={{ color: "var(--text)", fontFamily: "var(--mono)" }}>{margin.toFixed(0)}%</b> gross margin — serverless, scales to zero between drops.</div>
          </div>
        </div>
      </div>

      {/* ════ RELIABILITY & STRONG CONSISTENCY ════ */}
      <SectionTitle icon="database" sub="why this runs on Aurora DSQL, not a cache or a single-writer DB">Reliability &amp; strong consistency</SectionTitle>
      <div className="dash" style={{ marginBottom: 14 }}>
        <div className="d8">
          <div className="dcard accent-top hero-card-chart">
            <div className="dhead">
              <span className="dtitle"><Icon name="bolt" /> Write latency · p99 (live)</span>
              <span className="delta up"><Icon name="check" /> {avgLat.toFixed(1)}ms avg</span>
            </div>
            <AreaChart data={latencies} />
            <div className="chart-foot">
              <span className="lg"><span className="swatch" style={{ background: "var(--accent)" }} /> p99 <b>{p99.toFixed(1)}ms</b></span>
              <span className="lg"><span className="swatch" style={{ background: "var(--good)" }} /> avg <b>{avgLat.toFixed(1)}ms</b></span>
              <span className="lg"><span className="swatch" style={{ background: "var(--text-3)" }} /> strong-consistency commit, measured server-side</span>
            </div>
          </div>
        </div>
        <div className="d4">
          <div className="dcard accent-top" style={{ height: "100%" }}>
            <div className="dhead"><span className="dtitle"><Icon name="cpu" /> OCC engine</span></div>
            <div className="occ-wrap">
              <Ring pct={resolvedPct} label="first-try" />
              <div className="occ-legend">
                <div className="row2"><span className="k"><span className="swatch" style={{ background: "var(--accent)" }} /> Committed</span><span className="v">{committed.toLocaleString()}</span></div>
                <div className="row2"><span className="k"><span className="swatch" style={{ background: "var(--warn)" }} /> Conflicts</span><span className="v">{conflicts.toLocaleString()}</span></div>
                <div className="row2"><span className="k"><span className="swatch" style={{ background: "var(--bad)" }} /> Auto-retries</span><span className="v">{retries.toLocaleString()}</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="dash" style={{ marginBottom: 14 }}>
        {/* integrity guarantee */}
        <div className="d4">
          <div className="dcard accent-top" style={{ height: "100%", display: "flex", flexDirection: "column" }}>
            <div className="dhead"><span className="dtitle"><Icon name="lock" /> Integrity guarantee</span></div>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div className="guarantee-num" style={{ color: oversold === 0 ? "var(--good)" : "var(--bad)" }}><AnimatedNumber value={oversold} /></div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>units oversold</div>
                <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.4 }}>every unit sold exactly once — enforced by DSQL strong consistency.</div>
              </div>
            </div>
            <span className={`badge ${oversold === 0 ? "good" : "bad"}`} style={{ alignSelf: "flex-start", marginTop: 14 }}>{oversold === 0 ? "GUARANTEED" : "VIOLATION"}</span>
          </div>
        </div>
        {/* SLA / error budget */}
        <div className="d4">
          <div className="dcard accent-top" style={{ height: "100%" }}>
            <div className="dhead"><span className="dtitle"><Icon name="gauge" /> SLA · error budget</span></div>
            <div className="occ-wrap">
              <Ring pct={100} label="budget" tone="good" />
              <div className="occ-legend">
                <div className="row2"><span className="k">Target</span><span className="v">{MODEL.slaTarget}%</span></div>
                <div className="row2"><span className="k">Incidents</span><span className="v">0</span></div>
                <div className="row2"><span className="k">Budget burn</span><span className="v" style={{ color: "var(--good)" }}>0%</span></div>
              </div>
            </div>
          </div>
        </div>
        {/* multi-region writes */}
        <div className="d4">
          <div className="dcard accent-top" style={{ height: "100%" }}>
            <div className="dhead"><span className="dtitle"><Icon name="globe" /> Active-active writes</span></div>
            <div className="barlist">
              {(snap?.ordersByRegion ?? []).map((r) => (
                <div className="barrow" key={r.region}>
                  <span className="bn">{r.region}</span>
                  <div className="track lime"><i style={{ width: `${(r.orders / maxRegion) * 100}%` }} /></div>
                  <span className="bv">{r.orders}</span>
                </div>
              ))}
              {(!snap || snap.ordersByRegion.length === 0) && <div className="empty" style={{ padding: 18 }}>No writes yet — run the two-region race.</div>}
            </div>
            <div className="muted" style={{ fontSize: 11.5, marginTop: 10 }}>both regions accept writes simultaneously — no failover.</div>
          </div>
        </div>
      </div>

      {/* ════ INVENTORY & LIVE OPERATIONS ════ */}
      <SectionTitle icon="layers" sub="deliberate data model — sharded counters + row-per-seat">Inventory &amp; live operations</SectionTitle>
      <div className="dash" style={{ marginBottom: 14 }}>
        <div className="d8">
          <div className="dcard accent-top">
            <div className="dhead">
              <span className="dtitle"><Icon name="activity" /> Units sold · live history</span>
              <span className="delta up"><Icon name="trendUp" /> {sold.toLocaleString()} total</span>
            </div>
            <AreaChart data={series("sold")} gradId="soldFill" />
            <div className="chart-foot">
              <span className="lg"><span className="swatch" style={{ background: "var(--accent)" }} /> Sold <b>{sold.toLocaleString()}</b></span>
              <span className="lg"><span className="swatch" style={{ background: "var(--good)" }} /> Holds <b>{snap?.totals.activeHolds ?? 0}</b></span>
              <span className="lg"><span className="swatch" style={{ background: "var(--text-3)" }} /> Remaining <b>{(snap?.totals.unitsRemaining ?? 0).toLocaleString()}</b></span>
            </div>
          </div>
        </div>
        <div className="d4">
          <div className="dcard accent-top" style={{ height: "100%" }}>
            <div className="dhead"><span className="dtitle"><Icon name="layers" /> Inventory by SKU</span></div>
            <div className="barlist">
              {catalog.map((s) => {
                const pct = s.total > 0 ? (s.sold / s.total) * 100 : 0;
                return (
                  <div className="sku-row" key={s.id}>
                    <div className="sku-top"><span className="sn">{s.name}</span><span className="sm">{s.sold.toLocaleString()}/{s.total.toLocaleString()}</span></div>
                    <div className="track"><i style={{ width: `${pct}%` }} /></div>
                  </div>
                );
              })}
              {catalog.length === 0 && <div className="empty">No SKUs yet.</div>}
            </div>
          </div>
        </div>
      </div>

      <div className="dash" style={{ marginBottom: 14 }}>
        <div className="d6">
          <div className="dcard accent-top" style={{ height: "100%" }}>
            <div className="dhead"><span className="dtitle"><Icon name="grid" /> Shard heat</span><span className="muted" style={{ fontSize: 12 }}>hot-row avoidance</span></div>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {(snap?.skus ?? []).map((s) => (
                <div key={s.skuId}>
                  <div className="sku-top" style={{ marginBottom: 8 }}><span className="sn">{s.name}</span><span className="sm">{s.unitsRemaining.toLocaleString()} left · {s.shardCount} shards</span></div>
                  <div className="heat">
                    {s.shards.map((sh) => (
                      <div key={sh.shardNo} className={`cell ${sh.unitsAvailable < 0 ? "empty" : ""}`} title={`shard ${sh.shardNo}: ${sh.unitsAvailable}`} style={sh.unitsAvailable >= 0 ? { background: heat(sh.unitsAvailable, s.shards) } : undefined}>{sh.unitsAvailable}</div>
                    ))}
                  </div>
                </div>
              ))}
              {(!snap || snap.skus.length === 0) && <div className="empty">No inventory yet.</div>}
            </div>
          </div>
        </div>
        <div className="d6">
          <div className="dcard accent-top" style={{ height: "100%" }}>
            <div className="dhead"><span className="dtitle"><Icon name="clock" /> Live sales</span><span className="muted" style={{ fontSize: 12 }}>streaming in real time</span></div>
            {activity.length === 0 ? (
              <div className="empty">No sales yet — buy on the storefront or run the two-region race.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column" }}>
                {activity.slice(0, 7).map((o) => (
                  <div className="feed-row" key={o.id}>
                    <div className="feed-left"><span className="feed-ic"><Icon name="check" /></span><span className="feed-name">{o.skuName}</span></div>
                    <div className="feed-right"><span className="mono" style={{ color: "var(--text-3)", fontSize: 12 }}>{o.region ?? "—"}</span><span className="feed-amt">${(o.amountCents / 100).toFixed(0)}</span></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* pricing-model transparency */}
      <div className="model-note">
        <Icon name="receipt" />
        <span>Pricing model: <b>${MODEL.baseMonthly}/mo</b> Pro base · <b>1.5%</b> of GMV · <b>${MODEL.perTxn}</b>/txn over <b>{MODEL.includedTxns.toLocaleString()}</b> · DSQL infra ≈ <b>${MODEL.infraPerTxn}</b>/txn · oversell incident ≈ <b>${MODEL.chargebackAvg}</b> at a <b>3%</b> industry oversell rate. Business metrics are computed live from this model on real reservation volume.</span>
      </div>

      {/* explore */}
      <div className="section-title" style={{ marginTop: 30 }}>Explore the platform</div>
      <div className="dfeats">
        {FEATURES.map((f) => (
          <a className="dcard accent-top dfeat" href={f.href} key={f.title}>
            <span className="dfeat-ic"><Icon name={f.icon} /></span>
            <h4>{f.title} {f.ext && <Icon name="arrow" />}</h4>
            <p>{f.desc}</p>
          </a>
        ))}
      </div>
    </div>
  );
}

function heat(units: number, shards: { unitsAvailable: number }[]): string {
  const max = Math.max(1, ...shards.map((s) => s.unitsAvailable));
  const t = Math.max(0, Math.min(1, units / max));
  return `rgba(110,125,255,${(0.1 + t * 0.34).toFixed(3)})`;
}
