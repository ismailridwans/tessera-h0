"use client";

import { useCallback, useEffect, useState } from "react";
import { CopyButton } from "@/components/ui";

type Json = Record<string, unknown>;
type Api = (method: string, path: string, body?: Json) => Promise<Json>;

const TABS = ["Catalog", "Orders", "API keys", "Webhooks"] as const;
type Tab = (typeof TABS)[number];

export default function Admin() {
  const [key, setKey] = useState("");
  const [connected, setConnected] = useState(false);
  const [tab, setTab] = useState<Tab>("Catalog");

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("tessera_key") : null;
    if (saved) setKey(saved);
  }, []);

  const api = useCallback<Api>(
    async (method, path, body) => {
      const res = await fetch(path, {
        method,
        headers: { authorization: `Bearer ${key}`, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
      return data as Json;
    },
    [key],
  );

  async function connect() {
    try {
      await api("GET", "/api/v1/skus");
      localStorage.setItem("tessera_key", key);
      setConnected(true);
    } catch {
      setConnected(false);
      alert("Could not authenticate that key.");
    }
  }

  return (
    <div className="container" style={{ paddingTop: 32 }}>
      <div className="eyebrow">Tenant control plane</div>
      <h1 className="h1" style={{ fontSize: "clamp(24px,4vw,34px)", marginBottom: 8 }}>Console</h1>
      <p className="lede" style={{ marginBottom: 24 }}>
        Everything here is the public API — the console just calls <span className="code">/api/v1/*</span> with your key.
      </p>

      {!connected ? (
        <div className="card" style={{ maxWidth: 560 }}>
          <label className="field-label">API key</label>
          <div className="row" style={{ gap: 8 }}>
            <input
              className="input"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="tsk_…  (printed by `npm run db:seed`)"
            />
            <button className="btn" onClick={connect}>Connect</button>
          </div>
          <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>
            Don&apos;t have one? Run <span className="code">npm run db:seed</span> — it prints a key once.
          </p>
        </div>
      ) : (
        <div className="console">
          <aside className="sidebar">
            {TABS.map((t) => (
              <button key={t} className={`side-link ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
            <button
              className="side-link"
              style={{ marginTop: 12, color: "var(--text-3)" }}
              onClick={() => { localStorage.removeItem("tessera_key"); setConnected(false); }}
            >
              Disconnect
            </button>
          </aside>
          <div>
            {tab === "Catalog" && <Catalog api={api} />}
            {tab === "Orders" && <Orders api={api} />}
            {tab === "API keys" && <Keys api={api} />}
            {tab === "Webhooks" && <Webhooks api={api} />}
          </div>
        </div>
      )}
    </div>
  );
}

function Catalog({ api }: { api: Api }) {
  const [events, setEvents] = useState<Json[]>([]);
  const [skus, setSkus] = useState<Json[]>([]);
  const [evName, setEvName] = useState("");
  const [form, setForm] = useState({ eventId: "", name: "", priceCents: 5000, shardCount: 8, totalUnits: 1000 });

  const load = useCallback(async () => {
    setEvents(((await api("GET", "/api/v1/events")).data as Json[]) ?? []);
    setSkus(((await api("GET", "/api/v1/skus")).data as Json[]) ?? []);
  }, [api]);
  useEffect(() => void load(), [load]);

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="card stack">
        <b>Events</b>
        <div className="row" style={{ gap: 8 }}>
          <input className="input" placeholder="New event name" value={evName} onChange={(e) => setEvName(e.target.value)} />
          <button className="btn" onClick={async () => { if (evName) { await api("POST", "/api/v1/events", { name: evName }); setEvName(""); load(); } }}>Create</button>
        </div>
        <table>
          <thead><tr><th>Name</th><th>ID</th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={String(e.id)}>
                <td style={{ color: "var(--text)" }}>{String(e.name)}</td>
                <td><span className="code">{String(e.id).slice(0, 8)}…</span></td>
              </tr>
            ))}
            {events.length === 0 && <tr><td colSpan={2} className="empty">No events yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card stack">
        <b>SKUs &amp; sharded inventory</b>
        <div className="row wrap" style={{ gap: 8 }}>
          <input className="input" style={{ flex: "2 1 180px" }} placeholder="eventId (copy from above)" value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })} />
          <input className="input" style={{ flex: "2 1 140px" }} placeholder="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="input" style={{ width: 96 }} type="number" placeholder="price¢" value={form.priceCents} onChange={(e) => setForm({ ...form, priceCents: +e.target.value })} />
          <input className="input" style={{ width: 84 }} type="number" placeholder="shards" value={form.shardCount} onChange={(e) => setForm({ ...form, shardCount: +e.target.value })} />
          <input className="input" style={{ width: 96 }} type="number" placeholder="units" value={form.totalUnits} onChange={(e) => setForm({ ...form, totalUnits: +e.target.value })} />
          <button className="btn" onClick={async () => { try { await api("POST", "/api/v1/skus", form); load(); } catch (e) { alert((e as Error).message); } }}>Create</button>
        </div>
        <table>
          <thead><tr><th>Name</th><th>Price</th><th>Remaining</th><th>Shards</th></tr></thead>
          <tbody>
            {skus.map((s) => (
              <tr key={String(s.id)}>
                <td style={{ color: "var(--text)" }}>{String(s.name)}</td>
                <td>${(Number(s.priceCents) / 100).toFixed(0)}</td>
                <td className="mono">{String(s.remaining)}</td>
                <td className="mono">{String(s.shardCount)}</td>
              </tr>
            ))}
            {skus.length === 0 && <tr><td colSpan={4} className="empty">No SKUs yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Orders({ api }: { api: Api }) {
  const [list, setList] = useState<Json[]>([]);
  const load = useCallback(async () => setList(((await api("GET", "/api/v1/orders")).data as Json[]) ?? []), [api]);
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [load]);
  return (
    <div className="card stack">
      <div className="row between"><b>Orders</b><span className="badge neutral">{list.length}</span></div>
      <table>
        <thead><tr><th>Order</th><th>Amount</th><th>Region</th></tr></thead>
        <tbody>
          {list.map((o) => (
            <tr key={String(o.id)}>
              <td><span className="code">{String(o.id).slice(0, 8)}…</span></td>
              <td style={{ color: "var(--text)" }}>${(Number(o.amountCents) / 100).toFixed(0)}</td>
              <td className="mono">{String(o.region ?? "—")}</td>
            </tr>
          ))}
          {list.length === 0 && <tr><td colSpan={3} className="empty">No orders yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function Keys({ api }: { api: Api }) {
  const [list, setList] = useState<Json[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const load = useCallback(async () => setList(((await api("GET", "/api/v1/keys")).data as Json[]) ?? []), [api]);
  useEffect(() => void load(), [load]);
  return (
    <div className="card stack">
      <div className="row between">
        <b>API keys</b>
        <button className="btn sm" onClick={async () => { const k = await api("POST", "/api/v1/keys", { name: "Console key" }); setFresh(String(k.raw)); load(); }}>Mint key</button>
      </div>
      {fresh && (
        <div className="panel row between" style={{ padding: "10px 12px" }}>
          <span className="code" style={{ color: "var(--good)" }}>{fresh}</span>
          <CopyButton text={fresh} />
        </div>
      )}
      <table>
        <thead><tr><th>Name</th><th>Prefix</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {list.map((k) => (
            <tr key={String(k.id)}>
              <td style={{ color: "var(--text)" }}>{String(k.name)}</td>
              <td><span className="code">{String(k.prefix)}…</span></td>
              <td><span className={`badge ${k.revokedAt ? "bad" : "good"}`}>{k.revokedAt ? "revoked" : "active"}</span></td>
              <td>{!k.revokedAt && <button className="btn ghost sm" onClick={async () => { await api("DELETE", `/api/v1/keys/${k.id}`); load(); }}>Revoke</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Webhooks({ api }: { api: Api }) {
  const [list, setList] = useState<Json[]>([]);
  const [deliveries, setDeliveries] = useState<Json[]>([]);
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const load = useCallback(async () => {
    setList(((await api("GET", "/api/v1/webhooks")).data as Json[]) ?? []);
    setDeliveries(((await api("GET", "/api/v1/webhooks/deliveries")).data as Json[]) ?? []);
  }, [api]);
  useEffect(() => void load(), [load]);
  return (
    <div className="stack" style={{ gap: 22 }}>
    <div className="card stack">
      <b>Webhook endpoints</b>
      <div className="row" style={{ gap: 8 }}>
        <input className="input" placeholder="https://your-app.com/webhooks/tessera" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="btn" onClick={async () => { try { const w = await api("POST", "/api/v1/webhooks", { url, events: "*" }); setSecret(String(w.secret)); setUrl(""); load(); } catch (e) { alert((e as Error).message); } }}>Add</button>
      </div>
      {secret && (
        <div className="panel row between" style={{ padding: "10px 12px" }}>
          <span className="muted" style={{ fontSize: 12 }}>signing secret (shown once):&nbsp;<span className="code" style={{ color: "var(--good)" }}>{secret}</span></span>
          <CopyButton text={secret} />
        </div>
      )}
      <table>
        <thead><tr><th>URL</th><th>Events</th><th>Active</th><th></th></tr></thead>
        <tbody>
          {list.map((w) => (
            <tr key={String(w.id)}>
              <td><span className="code">{String(w.url)}</span></td>
              <td className="mono">{String(w.events)}</td>
              <td><span className={`badge ${w.active ? "good" : "neutral"}`}>{String(w.active)}</span></td>
              <td><button className="btn ghost sm" onClick={async () => { try { await api("POST", `/api/v1/webhooks/${w.id}/test`); load(); } catch (e) { alert((e as Error).message); } }}>Send test</button></td>
            </tr>
          ))}
          {list.length === 0 && <tr><td colSpan={4} className="empty">No webhooks yet.</td></tr>}
        </tbody>
      </table>
    </div>

      <div className="card stack">
        <div className="row between"><b>Recent deliveries</b><span className="badge neutral">{deliveries.length}</span></div>
        <table>
          <thead><tr><th>Event</th><th>Endpoint</th><th>Status</th><th>Code</th></tr></thead>
          <tbody>
            {deliveries.map((d) => (
              <tr key={String(d.id)}>
                <td className="mono">{String(d.event)}</td>
                <td><span className="code">{String(d.url).replace(/^https?:\/\//, "").slice(0, 28)}</span></td>
                <td><span className={`badge ${d.status === "delivered" ? "good" : "bad"}`}>{String(d.status)}</span></td>
                <td className="mono">{d.statusCode == null ? "—" : String(d.statusCode)}</td>
              </tr>
            ))}
            {deliveries.length === 0 && <tr><td colSpan={4} className="empty">No deliveries yet — add an endpoint and click “Send test”.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
