import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tessera — API reference",
  description: "Integrate oversell-proof reservations with the Tessera REST API and TypeScript SDK.",
};

type Verb = "get" | "post" | "delete";

interface Param {
  name: string;
  type: string;
  desc: string;
}
interface Ep {
  verb: Verb;
  path: string;
  desc: string;
  params?: Param[];
  req?: string;
  res: string;
}

const ENDPOINTS: { group: string; id: string; items: Ep[] }[] = [
  {
    group: "Reservations",
    id: "reservations",
    items: [
      {
        verb: "post",
        path: "/api/v1/reservations",
        desc: "Place a hold on inventory. Idempotent on idempotencyKey — safe to retry.",
        params: [
          { name: "skuId", type: "string", desc: "SKU to reserve from" },
          { name: "userId", type: "string", desc: "Your end-user's id" },
          { name: "idempotencyKey", type: "string", desc: "Unique per purchase attempt" },
          { name: "qty", type: "number?", desc: "Defaults to 1" },
        ],
        req: `curl -X POST https://your-app.vercel.app/api/v1/reservations \\
  -H "authorization: Bearer $TESSERA_API_KEY" \\
  -H "content-type: application/json" \\
  -d '{"skuId":"...","userId":"u_42","idempotencyKey":"a1b2c3"}'`,
        res: `{ "object": "reservation", "status": "held",
  "holdId": "9f8e...", "shardNo": 3, "idempotent": false }`,
      },
      {
        verb: "post",
        path: "/api/v1/reservations/{holdId}/confirm",
        desc: "Capture payment and convert the hold into a confirmed order.",
        params: [{ name: "paymentToken", type: "string?", desc: '"tok_fail" forces a decline' }],
        req: `curl -X POST .../api/v1/reservations/9f8e.../confirm \\
  -H "authorization: Bearer $TESSERA_API_KEY" \\
  -d '{"paymentToken":"tok_demo"}'`,
        res: `{ "object": "order", "status": "confirmed",
  "orderId": "7c1a...", "amountCents": 25000, "paymentRef": "mock_9f8e..." }`,
      },
    ],
  },
  {
    group: "Catalog",
    id: "catalog",
    items: [
      {
        verb: "get",
        path: "/api/v1/inventory/{skuId}",
        desc: "Live remaining stock for a SKU (sum across shards).",
        res: `{ "object": "inventory", "skuId": "...",
  "unitsRemaining": 4982, "shards": 16 }`,
      },
      {
        verb: "post",
        path: "/api/v1/skus",
        desc: "Create a SKU and its sharded inventory.",
        params: [
          { name: "eventId", type: "string", desc: "Parent event" },
          { name: "name", type: "string", desc: "Display name" },
          { name: "priceCents", type: "number", desc: "Unit price" },
          { name: "totalUnits", type: "number", desc: "Inventory to allocate" },
          { name: "shardCount", type: "number?", desc: "Rows to spread units across (default 8)" },
        ],
        res: `{ "object": "sku", "id": "...", "shardCount": 16, "totalUnits": 5000 }`,
      },
      {
        verb: "get",
        path: "/api/v1/orders",
        desc: "List recent confirmed orders for your tenant.",
        res: `{ "object": "list", "data": [ { "id": "...", "amountCents": 8000, "region": "us-east-1" } ] }`,
      },
    ],
  },
  {
    group: "Keys & webhooks",
    id: "keys",
    items: [
      {
        verb: "post",
        path: "/api/v1/keys",
        desc: "Mint a new API key. The raw secret is returned once.",
        res: `{ "object": "api_key", "id": "...", "prefix": "tsk_5JTneAS", "raw": "tsk_..." }`,
      },
      {
        verb: "delete",
        path: "/api/v1/keys/{keyId}",
        desc: "Revoke a key immediately.",
        res: `{ "object": "api_key", "id": "...", "revoked": true }`,
      },
      {
        verb: "post",
        path: "/api/v1/webhooks",
        desc: "Register an endpoint. A signing secret is returned once.",
        params: [
          { name: "url", type: "string", desc: "Your https endpoint" },
          { name: "events", type: "string?", desc: '"*" or csv (default "*")' },
        ],
        res: `{ "object": "webhook_endpoint", "id": "...", "secret": "whsec_..." }`,
      },
    ],
  },
];

export default function Docs() {
  return (
    <div className="container" style={{ paddingTop: 32 }}>
      <div className="eyebrow">Developers</div>
      <h1 className="h1" style={{ fontSize: "clamp(26px,4vw,38px)", marginBottom: 8 }}>API reference</h1>
      <p className="lede" style={{ marginBottom: 26 }}>
        A REST API and typed SDK for oversell-proof reservations. Authenticate every request with an API
        key from the <a href="/app/console">console</a>.
      </p>

      <div className="docs-layout">
        <nav className="docs-nav">
          <a href="#quickstart">Quickstart</a>
          <a href="#auth">Authentication</a>
          {ENDPOINTS.map((g) => (
            <a key={g.id} href={`#${g.id}`}>{g.group}</a>
          ))}
          <a href="#webhooks-verify">Verifying webhooks</a>
          <a href="#errors">Errors</a>
        </nav>

        <div className="stack" style={{ gap: 30 }}>
          <section id="quickstart" className="stack">
            <h2 style={{ margin: 0, fontSize: 20 }}>Quickstart</h2>
            <div className="terminal">
              <div className="bar"><i /><i /><i /><span className="t">checkout.ts</span></div>
              <pre>
<span className="kw">import</span> {"{ TesseraClient }"} <span className="kw">from</span> <span className="st">&quot;tessera-sdk&quot;</span>;

<span className="kw">const</span> tessera = <span className="kw">new</span> <span className="fn">TesseraClient</span>({"{"} apiKey: process.env.TESSERA_API_KEY! {"}"});

<span className="kw">const</span> hold  = <span className="kw">await</span> tessera.<span className="fn">reserve</span>({"{"} skuId, userId, idempotencyKey: <span className="fn">crypto</span>.<span className="fn">randomUUID</span>() {"}"});
<span className="kw">const</span> order = <span className="kw">await</span> tessera.<span className="fn">confirm</span>(hold.holdId, {"{"} paymentToken: <span className="st">&quot;tok_demo&quot;</span> {"}"});
              </pre>
            </div>
          </section>

          <section id="auth" className="stack">
            <h2 style={{ margin: 0, fontSize: 20 }}>Authentication</h2>
            <p className="lede" style={{ fontSize: 15 }}>
              Pass your key as a bearer token on every request. Keys are tenant-scoped; the raw secret is
              shown only once at creation. Locally, <span className="code">npm run db:seed</span> prints one.
            </p>
            <div className="code" style={{ display: "inline-block" }}>authorization: Bearer tsk_live_…</div>
          </section>

          {ENDPOINTS.map((g) => (
            <section key={g.id} id={g.id} className="stack" style={{ gap: 16 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>{g.group}</h2>
              {g.items.map((ep) => (
                <div className="card endpoint" key={ep.path + ep.verb}>
                  <div className="sig">
                    <span className={`method ${ep.verb}`}>{ep.verb.toUpperCase()}</span>
                    <span className="path">{ep.path}</span>
                  </div>
                  <p style={{ margin: 0, color: "var(--text-2)", fontSize: 14 }}>{ep.desc}</p>
                  {ep.params && (
                    <table>
                      <thead><tr><th>Param</th><th>Type</th><th>Description</th></tr></thead>
                      <tbody>
                        {ep.params.map((p) => (
                          <tr key={p.name}>
                            <td><span className="code">{p.name}</span></td>
                            <td className="mono" style={{ color: "var(--text-3)" }}>{p.type}</td>
                            <td>{p.desc}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {ep.req && (
                    <div className="terminal">
                      <div className="bar"><i /><i /><i /><span className="t">request</span></div>
                      <pre>{ep.req}</pre>
                    </div>
                  )}
                  <div className="terminal">
                    <div className="bar"><i /><i /><i /><span className="t">200 response</span></div>
                    <pre>{ep.res}</pre>
                  </div>
                </div>
              ))}
            </section>
          ))}

          <section id="webhooks-verify" className="stack">
            <h2 style={{ margin: 0, fontSize: 20 }}>Verifying webhooks</h2>
            <p className="lede" style={{ fontSize: 15 }}>
              Each delivery is signed with HMAC-SHA256 over the raw body in the{" "}
              <span className="code">tessera-signature</span> header. Recompute and compare:
            </p>
            <div className="terminal">
              <div className="bar"><i /><i /><i /><span className="t">verify.ts</span></div>
              <pre>
<span className="kw">import</span> {"{ createHmac }"} <span className="kw">from</span> <span className="st">&quot;node:crypto&quot;</span>;

<span className="kw">const</span> expected = <span className="st">&quot;sha256=&quot;</span> +
  <span className="fn">createHmac</span>(<span className="st">&quot;sha256&quot;</span>, secret).<span className="fn">update</span>(rawBody).<span className="fn">digest</span>(<span className="st">&quot;hex&quot;</span>);
<span className="kw">if</span> (expected === req.headers[<span className="st">&quot;tessera-signature&quot;</span>]) {"{"} <span className="cm">/* trusted */</span> {"}"}
              </pre>
            </div>
          </section>

          <section id="errors" className="stack">
            <h2 style={{ margin: 0, fontSize: 20 }}>Errors</h2>
            <div className="card" style={{ padding: 0, overflow: "hidden" }}>
              <table>
                <thead><tr><th>Status</th><th>Meaning</th></tr></thead>
                <tbody>
                  <tr><td className="mono">201 / 200</td><td>Success</td></tr>
                  <tr><td className="mono">401</td><td>Missing or invalid API key</td></tr>
                  <tr><td className="mono">402</td><td>Payment declined</td></tr>
                  <tr><td className="mono">404</td><td>Resource not found for your tenant</td></tr>
                  <tr><td className="mono">409</td><td>Sold out / hold not confirmable</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
