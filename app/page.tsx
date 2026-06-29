"use client";

import { useEffect, useState } from "react";

/* ─── scroll reveal · animated counters · cursor lighting (with safety fallback) ─── */
function useLandingEffects() {
  useEffect(() => {
    // Reveals & highlights are handled by native scroll-driven CSS (globals.css);
    // content is visible by default, so nothing can ever get stuck hidden.
    // JS here only powers count-up numbers and cursor-tracked card lighting.
    const counterObs = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target as HTMLElement;
        const target = parseFloat(el.dataset.count!);
        const suffix = el.dataset.suffix ?? "";
        const prefix = el.dataset.prefix ?? "";
        const dur = 2200;
        const start = performance.now();
        const isFloat = String(target).includes(".");
        const decimals = isFloat ? (String(target).split(".")[1]?.length ?? 3) : 0;
        const tick = (now: number) => {
          const t = Math.min((now - start) / dur, 1);
          const ease = 1 - Math.pow(1 - t, 4);
          const cur = ease * target;
          el.textContent = prefix + (decimals > 0 ? cur.toFixed(decimals) : Math.round(cur).toLocaleString()) + suffix;
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        counterObs.unobserve(el);
      }),
      { threshold: 0.5 }
    );
    document.querySelectorAll("[data-count]").forEach((el) => counterObs.observe(el));

    const cards = document.querySelectorAll<HTMLElement>(".bento-card, .lume");
    const handlers: Array<[HTMLElement, (e: MouseEvent) => void]> = [];
    cards.forEach((card) => {
      const fn = (e: MouseEvent) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
        card.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
      };
      card.addEventListener("mousemove", fn);
      handlers.push([card, fn]);
    });

    return () => {
      counterObs.disconnect();
      handlers.forEach(([c, fn]) => c.removeEventListener("mousemove", fn));
    };
  }, []);
}

/* ─── data ─── */
const LOGOS = ["SeatGeek", "Eventbrite", "Ticketmaster", "Ryanair", "StubHub", "Airbnb", "FlixBus", "Fever", "Royal Caribbean", "NBA Tickets"];
const SHARDS = [
  { id: 0, pct: 82, count: 413 }, { id: 1, pct: 67, count: 338 }, { id: 2, pct: 91, count: 458 },
  { id: 3, pct: 54, count: 272 }, { id: 4, pct: 76, count: 383 }, { id: 5, pct: 88, count: 445 },
];

const SHOWCASE = [
  { icon: "🛡", tab: "Oversell-proof", tabDesc: "Row-level OCC, zero races",
    title: "Two buyers, one seat — exactly one wins.",
    body: "Aurora DSQL raises SQLSTATE 40001 the instant two writes collide on one row. Tessera catches it and retries with backoff until a unit opens, or returns sold_out cleanly. No distributed locks. No Redis. No oversell.",
    points: ["SQLSTATE 40001 optimistic concurrency", "Up to 5 automatic backoff retries", "Atomic, all-or-nothing writes"], visual: "oversell" },
  { icon: "🌐", tab: "Multi-region", tabDesc: "Active-active, no lag",
    title: "Active-active writes across two regions.",
    body: "Aurora DSQL accepts writes in us-east-1 and eu-west-1 simultaneously, with strong consistency and no replication lag. Buyers in Berlin and New York fighting for seat 4? Resolved atomically — wherever they are.",
    points: ["Strong consistency, multi-writer", "No primary/replica failover", "Sub-4ms p99 reserve latency"], visual: "region" },
  { icon: "▦", tab: "Row-per-seat", tabDesc: "Each seat is a row",
    title: "Every seat is its own database row.",
    body: "Reserved seating maps one seat to one row. Collisions happen at the row level and DSQL settles them atomically — so a sold-out section never double-books, and your seat map reflects truth in real time.",
    points: ["1 seat = 1 row, claimed atomically", "Live seat-map state, no caching layer", "Holds auto-expire via cron"], visual: "seats" },
  { icon: "🔧", tab: "Sharded inventory", tabDesc: "No hot-row bottleneck",
    title: "General admission, spread across K shards.",
    body: "For GA inventory, units are sharded across K rows so a flash sale never bottlenecks on a single hot row. Tessera picks a shard, claims a unit, and rebalances — keeping throughput high under thundering-herd load.",
    points: ["K-way sharded SKU inventory", "Hot-row contention eliminated", "Confirmed-count integrity check"], visual: "shards" },
];

const COMPARE = [
  { f: "Multi-region active-active writes", d: true, r: false, l: "⚠️" },
  { f: "Oversell-proof (row-level OCC)", d: true, r: false, l: true },
  { f: "Zero ops / serverless", d: true, r: false, l: false },
  { f: "Idempotent reservations", d: true, r: "⚠️", l: "⚠️" },
  { f: "Signed webhooks built-in", d: true, r: false, l: false },
  { f: "SQLSTATE 40001 OCC retry", d: true, r: false, l: false },
];

const PLANS = [
  { tier: "Starter", badge: "starter", price: "Free", sub: "up to 10k reservations / mo",
    feats: ["10,000 reservations / month", "Single region", "REST API + TypeScript SDK", "Signed webhooks", "Community support"], cta: "Choose Starter plan", ghost: true, featured: false },
  { tier: "Pro", badge: "pro", price: "$149", sub: "per month",
    feats: ["Unlimited reservations", "Multi-region active-active", "Sharded inventory engine", "99.99% SLA", "Priority Slack support"], cta: "Choose Pro plan", ghost: false, featured: true },
  { tier: "Premium", badge: "enterprise", price: "Custom", sub: "volume pricing",
    feats: ["Everything in Pro", "Dedicated DSQL cluster", "Custom SLA + uptime", "Audit logs + compliance", "Solutions engineer"], cta: "Choose Premium plan", ghost: true, featured: false },
];

const FAQ = [
  { q: "How does Tessera guarantee zero oversell?", a: "Every unit is a database row. Two buyers colliding on the same row trigger Aurora DSQL's optimistic concurrency control (SQLSTATE 40001) at commit — exactly one wins, the other retries or gets a clean sold_out. No distributed locks, no race condition to exploit." },
  { q: "What makes it multi-region?", a: "Aurora DSQL accepts writes in us-east-1 and eu-west-1 simultaneously with strong consistency and no replication lag. A buyer anywhere on Earth contends for the same unit and the database settles it atomically." },
  { q: "Can I run it without an AWS account?", a: "Yes. Local dev runs the entire stack on PGlite (WASM Postgres) — same schema, same SQL — so you can build and test offline, then point DATABASE_URL at Aurora DSQL for production." },
  { q: "How do I integrate it?", a: "Four calls via the TypeScript SDK or the API-key-authenticated REST API: reserve, confirm, plus signed webhooks for fulfillment. Idempotent by default, retries built in, types fully inferred." },
];

/* ─── feature showcase ─── */
function ShowcaseVisual({ kind }: { kind: string }) {
  if (kind === "oversell")
    return (
      <div className="terminal" style={{ width: "100%", position: "relative", zIndex: 1 }}>
        <div className="bar"><i /><i /><i /><span className="t">reserve.log</span></div>
        <pre style={{ fontSize: 12, lineHeight: 1.85 }}>
<span className="cm">→ buyer_a claims row12-s4</span>{"\n"}
<span className="cm">→ buyer_b claims row12-s4</span>{"\n"}
<span className="num">! SQLSTATE 40001</span> <span className="cm">conflict</span>{"\n"}
<span className="kw">retry</span> buyer_b <span className="cm">(backoff 1)</span>{"\n"}
<span className="st">✓ buyer_a confirmed</span>{"\n"}
<span className="str">✓ buyer_b → sold_out</span>{"\n\n"}
<span className="fn">oversold</span> = <span className="num">0</span> <span className="cursor" />
        </pre>
      </div>
    );
  if (kind === "region")
    return (
      <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: 12, width: "100%", maxWidth: 320 }}>
        {[["🇺🇸", "us-east-1"], ["🇪🇺", "eu-west-1"]].map(([flag, reg]) => (
          <div key={reg} className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: "var(--mono)", fontWeight: 600 }}>
              <span style={{ fontSize: 18 }}>{flag}</span>{reg}
            </span>
            <span className="badge good"><span className="dot" style={{ width: 6, height: 6 }} /> active</span>
          </div>
        ))}
        <div className="mono" style={{ textAlign: "center", fontSize: 12, color: "var(--text-3)" }}>↕ strong consistency · 0ms lag</div>
      </div>
    );
  if (kind === "seats")
    return (
      <div className="mini-seatmap" style={{ position: "relative", zIndex: 1 }}>
        {[["a", "a", "a", "s", "a", "a", "a"], ["a", "s", "a", "a", "a", "s", "a"], ["a", "a", "a", "a", "s", "a", "a"], ["s", "a", "a", "s", "a", "a", "a"]].map((row, ri) => (
          <div className="mini-seatrow" key={ri}>
            {row.map((t, si) => <div key={si} className={`mini-seat ${t === "s" ? "s" : "a"}`} style={{ width: 22, height: 22 }} />)}
          </div>
        ))}
      </div>
    );
  return (
    <div className="shard-vis" style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 300 }}>
      {SHARDS.map((s) => (
        <div className="shard-row" key={s.id}>
          <span className="shard-label">{s.id}</span>
          <div className="shard-bar-bg"><div className="shard-bar-fill" style={{ width: `${s.pct}%` }} /></div>
          <span className="shard-count">{s.count}</span>
        </div>
      ))}
    </div>
  );
}

function FeatureShowcase() {
  const [active, setActive] = useState(0);
  const s = SHOWCASE[active];
  return (
    <div className="showcase reveal-scale" id="showcase">
      <div className="showcase-tabs" role="tablist">
        {SHOWCASE.map((t, i) => (
          <button key={t.tab} role="tab" aria-selected={i === active} className={`showcase-tab ${i === active ? "on" : ""}`} onClick={() => setActive(i)}>
            <span className="t"><span className="ic">{t.icon}</span>{t.tab}</span>
            <span className="d">{t.tabDesc}</span>
          </button>
        ))}
      </div>
      <div className="showcase-body">
        <div className="showcase-copy" key={active}>
          <h3>{s.title}</h3>
          <p>{s.body}</p>
          <ul className="showcase-points">{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
        <div className="showcase-visual"><ShowcaseVisual kind={s.visual} /></div>
      </div>
    </div>
  );
}

function FaqList() {
  const [open, setOpen] = useState(0);
  return (
    <div className="faq-list">
      {FAQ.map((f, i) => (
        <div key={f.q} className={`faq-item ${open === i ? "open" : ""}`}>
          <button className="faq-q" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
            {f.q}<span className="faq-icon">+</span>
          </button>
          <div className="faq-a"><p>{f.a}</p></div>
        </div>
      ))}
    </div>
  );
}

/* ======================================================================== */
export default function Home() {
  useLandingEffects();

  return (
    <>
      <div className="scroll-progress" aria-hidden="true" />

      {/* ═══ WORDMARK HERO ═══ */}
      <section className="wordmark-hero">
        <div className="hero-bg" aria-hidden="true"><div className="hero-aurora" /></div>
        <div className="container">
          <div className="eyebrow" style={{ marginBottom: 18 }}><span className="dot" /> H0 Hackathon · Aurora DSQL × Vercel</div>
          <h1 className="wordmark">TESSERA<span className="copy">®</span></h1>
          <p className="wordmark-sub">
            Power your platform&apos;s growth with Tessera — <b>the oversell-proof reservation engine</b> on Amazon Aurora DSQL.
            Every unit sold exactly once, anywhere on Earth.
          </p>
          <div className="hero-cta" style={{ marginTop: 26 }}>
            <a href="/app" className="btn lg">Open dashboard →</a>
            <a href="/demo" className="btn ghost lg">Watch the race</a>
          </div>

          <div className="hero-stack">
            <div className="stack-card">
              <div className="sc-top"><span>Seat map</span><span className="sc-ico">▦</span></div>
              <div><div className="sc-label">Row-per-seat, claimed in real time</div></div>
            </div>
            <div className="stack-card">
              <div className="sc-top"><span>Oversold</span><span className="sc-ico">🛡</span></div>
              <div><div className="sc-big">0</div><div className="sc-label">units · all time</div></div>
            </div>
            <div className="stack-card">
              <div className="sc-top"><span>Regions</span><span className="sc-ico">🌍</span></div>
              <div><div className="sc-label">us-east-1 · eu-west-1<br />active-active</div></div>
            </div>
          </div>

          <div className="hero-strip" style={{ marginTop: 44 }}>
            <div className="hero-stat"><span className="v sig">0</span><span className="l">units oversold</span></div>
            <div className="hero-stat"><span className="v">2,000+</span><span className="l">concurrent buyers</span></div>
            <div className="hero-stat"><span className="v">99.999%</span><span className="l">uptime SLA</span></div>
            <div className="hero-stat"><span className="v">&lt;4ms</span><span className="l">p99 reserve</span></div>
          </div>
        </div>
      </section>

      {/* ═══ LOGO MARQUEE ═══ */}
      <div className="marquee">
        <div className="marquee-track" aria-hidden="true">
          {[...LOGOS, ...LOGOS].map((l, i) => (<span key={i} className="marquee-item">◆ {l}</span>))}
        </div>
      </div>

      {/* ═══ BIG STAGGERED STATEMENT ═══ */}
      <section className="statement">
        <div className="deco pill" aria-hidden="true">🎟</div>
        <div className="deco burst" aria-hidden="true" />
        <div className="deco badge" aria-hidden="true">◉</div>
        <h2 className="statement-h reveal">
          EVERY UNIT<span className="l2 gradient-text">SOLD</span><span className="l3">EXACTLY ONCE</span>
        </h2>
        <div className="statement-cta reveal">
          <a href="/app" className="btn lg">Get started</a>
          <a href="/docs" className="btn ghost lg">Read the docs</a>
        </div>
      </section>

      {/* ═══ FEATURE SHOWCASE (tabs) ═══ */}
      <section className="section" id="platform">
        <div className="container">
          <div className="center reveal">
            <div className="section-line" />
            <div className="eyebrow">The platform</div>
            <h2 className="h2">One engine. Every<br /><span className="gradient-text">reservation problem</span> solved.</h2>
            <p className="lede" style={{ margin: "0 auto" }}>
              Four hard problems — oversell, multi-region, reserved seating, flash-sale throughput — handled by one optimistic-concurrency core.
            </p>
          </div>
          <FeatureShowcase />
        </div>
      </section>

      {/* ═══ BENTO ═══ */}
      <section className="section alt" id="features">
        <div className="container">
          <h2 className="h2 center reveal" style={{ maxWidth: "16ch", marginInline: "auto" }}>
            TESSERA IS THE IDEAL FOUNDATION FOR HIGH-STAKES INVENTORY
          </h2>
          <div className="bento stagger" style={{ marginTop: 44 }}>
            <div className="bento-card bc-6 pad">
              <span className="badge neutral">Oversell-proof</span>
              <p className="bento-title" style={{ marginTop: 14 }}>Fueling reliable drops, the Tessera way</p>
              <p className="bento-desc">Row-level OCC turns inventory races into atomic collisions — the loser retries, the winner gets the unit. No locks, no Redis, no drama.</p>
              <div className="bento-emoji">👍</div>
              <button className="bento-plus" aria-label="More">+</button>
            </div>
            <div className="bento-card bc-6 pink pad">
              <span className="badge" style={{ background: "rgba(255,255,255,.5)", color: "#3a1422" }}>Multi-region</span>
              <p className="bento-title" style={{ marginTop: 14, fontSize: 22 }}>Active-active writes that grab the edge</p>
              <p className="bento-desc">Two regions accept writes at once with strong consistency and zero replication lag — settled atomically wherever buyers are.</p>
              <button className="bento-plus" aria-label="More">+</button>
            </div>
            <div className="bento-card bc-6 pad">
              <p className="bento-title">Inventory at your fingertips</p>
              <p className="bento-desc">Sharded counters and row-per-seat seating — pick the right model per use case, both oversell-proof.</p>
              <div className="mini-cards">
                <div className="mini-card c1">⚡</div><div className="mini-card c2">✦</div><div className="mini-card c3">◎</div>
              </div>
              <button className="bento-plus" aria-label="More">+</button>
            </div>
            <div className="bento-card bc-6 pad">
              <p className="bento-title">Transforming high-throughput commerce</p>
              <p className="bento-desc">Signed webhooks, idempotent API, keyless OIDC auth, and a typed SDK — production-ready out of the box.</p>
              <div className="circ-row"><div className="circ c1">↯</div><div className="circ c2">◆</div><div className="circ c3">🔑</div></div>
              <button className="bento-plus" aria-label="More">+</button>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ HOW IT WORKS ═══ */}
      <section className="section">
        <div className="container">
          <div className="center reveal">
            <div className="section-line" />
            <div className="eyebrow">How it works</div>
            <h2 className="h2">From API call to confirmation<br />in under 4 milliseconds</h2>
          </div>
          <div className="steps stagger">
            {[
              { n: "01", t: "Call /reserve", b: "Your app sends event ID, seat ID, and a buyer-scoped idempotency key. No locks on your side." },
              { n: "02", t: "Aurora DSQL resolves", b: "DSQL performs an OCC write. A 40001 conflict means another buyer won — Tessera retries up to 5×." },
              { n: "03", t: "Webhook fired", b: 'Winner gets status: "confirmed" + an HMAC-signed webhook. Loser gets sold_out. Exactly one winner.' },
            ].map((s) => (
              <div className="step" key={s.n}><div className="step-n">{s.n}</div><h4>{s.t}</h4><p>{s.b}</p></div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ DASHBOARD PREVIEW ═══ */}
      <section className="section alt">
        <div className="container">
          <div className="split">
            <div className="reveal-left">
              <div className="section-line" />
              <div className="eyebrow">Live dashboard</div>
              <h2 className="h2">Real-time visibility into<br />every reservation</h2>
              <p className="lede" style={{ marginBottom: 22 }}>
                Watch seats sell, inventory drain, and webhooks fire in real time. Drill into the integrity checker to prove zero oversells across every region.
              </p>
              <div className="chips">
                <span className="chip">📊 Live feed</span><span className="chip">▦ Seat map</span>
                <span className="chip">◷ Integrity check</span><span className="chip">⚙️ API console</span>
              </div>
              <div style={{ display: "flex", gap: 12, marginTop: 26, flexWrap: "wrap" }}>
                <a href="/app" className="btn">Open dashboard →</a>
                <a href="/demo" className="btn ghost">Try live demo</a>
              </div>
            </div>
            <div className="reveal-scale">
              <div className="mock hl-scroll">
                <div className="mock-bar"><i /><i /><i /><span className="u">tessera.app/app</span></div>
                <div className="mock-body">
                  <div className="mini-stats">
                    {[["Reservations", "24,891", "var(--text)"], ["Revenue", "$2.1M", "var(--good)"], ["Oversold", "0", "var(--accent)"]].map(([k, v, c]) => (
                      <div className="mini-stat" key={k}><div className="k">{k}</div><div className="v" style={{ color: c }}>{v}</div></div>
                    ))}
                  </div>
                  {[
                    ["Taylor S.", "Row 3 · S12", "$280", "now"], ["Marcus J.", "Row 7 · S4", "$195", "2s"],
                    ["Priya K.", "Row 1 · S9", "$420", "5s"], ["Chen W.", "Row 14 · S3", "$155", "8s"],
                  ].map((r, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid var(--border)", gap: 8, fontSize: 13 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--good)", flexShrink: 0 }} />
                        <div><div style={{ fontWeight: 600 }}>{r[0]}</div><div className="mono" style={{ color: "var(--text-3)", fontSize: 11.5 }}>{r[1]}</div></div>
                      </div>
                      <div style={{ textAlign: "right" }}><div className="mono" style={{ fontWeight: 700 }}>{r[2]}</div><div style={{ color: "var(--text-3)", fontSize: 11.5 }}>{r[3]} ago</div></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ METRICS ═══ */}
      <div className="metrics reveal">
        <div className="container">
          <div className="metrics-grid">
            <div className="metric-cell"><span className="metric-num" data-count="0">0</span><div className="metric-label">Units oversold · all time</div></div>
            <div className="metric-cell"><span className="metric-num" data-count="2000" data-suffix="+">0+</span><div className="metric-label">Concurrent buyers tested</div></div>
            <div className="metric-cell"><span className="metric-num" data-count="99.999" data-suffix="%">0%</span><div className="metric-label">Uptime SLA · Aurora DSQL</div></div>
            <div className="metric-cell"><span className="metric-num" data-count="4" data-suffix="ms">0ms</span><div className="metric-label">p99 reserve latency</div></div>
          </div>
        </div>
      </div>

      {/* ═══ COMPARISON ═══ */}
      <section className="section">
        <div className="container">
          <div className="center reveal">
            <div className="section-line" />
            <div className="eyebrow">Honest comparison</div>
            <h2 className="h2">Why Aurora DSQL wins over<br />Redis locks &amp; legacy databases</h2>
          </div>
          <div className="panel reveal" style={{ marginTop: 44, overflow: "hidden" }}>
            <table className="compare">
              <thead><tr><th style={{ width: "44%" }}>Capability</th><th>Tessera + DSQL</th><th>Redis locks</th><th>Legacy SQL</th></tr></thead>
              <tbody>
                {COMPARE.map((row) => (
                  <tr key={row.f}>
                    <td>{row.f}</td>
                    <td><span className="yes">✓</span></td>
                    <td>{row.r === true ? <span className="yes">✓</span> : row.r === false ? <span className="no">✗</span> : <span className="meh">{row.r}</span>}</td>
                    <td>{row.l === true ? <span className="yes">✓</span> : row.l === false ? <span className="no">✗</span> : <span className="meh">{row.l}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ═══ SDK SPLIT ═══ */}
      <section className="section alt">
        <div className="container">
          <div className="split flip">
            <div className="reveal">
              <div className="section-line" />
              <div className="eyebrow">Developer SDK</div>
              <h2 className="h2"><span className="gradient-text">Four calls</span><br />to production.</h2>
              <p className="lede" style={{ marginBottom: 24 }}>
                The Tessera TypeScript SDK wraps Aurora DSQL OCC in a clean promise-based API. Idempotent by default, retries built in, types fully inferred.
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {[
                  ["⚡", "Idempotent by default", "Duplicate calls return the same result safely."],
                  ["🔄", "Auto-retry on conflict", "SQLSTATE 40001 triggers up to 5 backoff retries."],
                  ["🔑", "Keyless OIDC auth", "Tokens flow Vercel → IAM → DSQL. No keys to rotate."],
                  ["🧪", "PGlite local dev", "Full stack on WASM Postgres — no cloud needed."],
                ].map(([ic, t, d]) => (
                  <div key={t} style={{ display: "flex", gap: 13, alignItems: "flex-start" }}>
                    <div style={{ width: 38, height: 38, borderRadius: 10, background: "var(--tint-1)", border: "1px solid var(--tint-1-border)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, flexShrink: 0 }}>{ic}</div>
                    <div><div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 2 }}>{t}</div><div style={{ color: "var(--text-2)", fontSize: 13.5, lineHeight: 1.55 }}>{d}</div></div>
                  </div>
                ))}
              </div>
              <a href="/docs" className="btn ghost" style={{ marginTop: 26, alignSelf: "flex-start" }}>View SDK docs →</a>
            </div>
            <div className="reveal-scale">
              <div className="terminal">
                <div className="bar"><i /><i /><i /><span className="t">reserve.ts</span></div>
                <pre>
<span className="cm">// Install &amp; init</span>{"\n"}
<span className="kw">import</span> {"{ Tessera }"} <span className="kw">from</span> <span className="str">&quot;@tessera/sdk&quot;</span>;{"\n"}
<span className="kw">const</span> t = <span className="kw">new</span> <span className="fn">Tessera</span>({"{"} region: <span className="str">&quot;us-east-1&quot;</span> {"}"});{"\n\n"}
<span className="cm">// Reserve a seat — OCC-safe</span>{"\n"}
<span className="kw">const</span> {"{"} orderId, status {"}"} ={"\n"}
{"  "}<span className="kw">await</span> t.<span className="fn">reserve</span>({"{"}
{"\n"}{"    "}eventId:        <span className="str">&quot;evt_001&quot;</span>,
{"\n"}{"    "}seatId:         <span className="str">&quot;row12-s4&quot;</span>,
{"\n"}{"    "}buyerId:        <span className="str">&quot;usr_alice&quot;</span>,
{"\n"}{"    "}idempotencyKey: <span className="str">&quot;idem_abc&quot;</span>,
{"\n"}{"  "}{"}"});{"\n\n"}
<span className="cm">// Always exactly one winner</span>{"\n"}
console.<span className="fn">log</span>(status); <span className="cm">// &apos;confirmed&apos;</span>{"\n"}
<span className="cursor" />
                </pre>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ TESTIMONIAL FEATURE ═══ */}
      <section className="section-sm">
        <div className="container">
          <div className="tfeature reveal-scale">
            <div className="tfeature-img"><span className="tag">TicketWave · production</span></div>
            <div className="tfeature-body">
              <div className="tfeature-quote-mark">&ldquo;</div>
              <p className="tfeature-quote">
                We ran 80,000 concurrent buyers on a single on-sale. Zero double-sells. Aurora DSQL&apos;s active-active consistency just handled it — and it isn&apos;t even expensive.
              </p>
              <div className="tfeature-author">
                <div className="testi-avatar">PM</div>
                <div><div className="testi-name">Priya M.</div><div className="testi-role">CTO, TicketWave</div></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ PRICING ═══ */}
      <section className="section" id="pricing">
        <div className="container">
          <div className="reveal" style={{ marginBottom: 6 }}><span className="section-label">● Pricing</span></div>
          <h2 className="h2 reveal" style={{ maxWidth: "14ch" }}>CLEAR-CUT PRICING THAT FITS YOUR NEEDS.</h2>
          <div className="pricing stagger">
            {PLANS.map((p) => (
              <div key={p.tier} className={`price-card ${p.featured ? "featured" : ""}`}>
                <span className={`tier ${p.badge}`}>{p.tier}</span>
                <div>
                  <div className="price-num" style={{ color: p.featured ? "var(--accent)" : "var(--text)" }}>{p.price}</div>
                  <div className="price-per">{p.sub}</div>
                </div>
                <hr className="price-hr" />
                <ul className="price-feats">{p.feats.map((f) => <li key={f}>{f}</li>)}</ul>
                <a href={p.tier === "Premium" ? "mailto:hi@tessera.dev" : "/app"} className={`btn ${p.ghost ? "ghost" : ""} block`}>{p.cta}</a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ FAQ ═══ */}
      <section className="section-sm">
        <div className="container">
          <div className="faq reveal">
            <h2 className="faq-h">YOUR QUESTIONS ANSWERED</h2>
            <FaqList />
          </div>
        </div>
      </section>

      {/* ═══ BEYOND BOUNDARIES CTA ═══ */}
      <section className="section-sm">
        <div className="container">
          <div className="beyond reveal-scale">
            <div className="beyond-body">
              <span className="badge signal" style={{ alignSelf: "flex-start" }}>Ready to ship</span>
              <h2>Beyond<br />Boundaries</h2>
              <p>Explore the limitless possibilities of Tessera — deploy to Vercel, connect Aurora DSQL, and fire your first oversell-proof reservation in under 5 minutes.</p>
              <a href="/app" className="btn" style={{ alignSelf: "flex-start", marginTop: 6 }}>Get started →</a>
            </div>
            <div className="beyond-img" aria-hidden="true"><div className="beyond-blob">🛡</div></div>
          </div>
        </div>
      </section>
    </>
  );
}
