/**
 * Tessera SDK — the client a tenant drops into their app to make any drop
 * oversell-proof. Zero dependencies; works in Node 18+ and the browser
 * (server-side use recommended so the API key isn't exposed).
 *
 *   import { TesseraClient } from "tessera-sdk";
 *   const tessera = new TesseraClient({ apiKey: process.env.TESSERA_API_KEY! });
 *   const hold = await tessera.reserve({ skuId, userId, idempotencyKey: crypto.randomUUID() });
 *   const order = await tessera.confirm(hold.holdId, { paymentToken: "tok_demo" });
 */

export interface TesseraClientOptions {
  apiKey: string;
  /** Defaults to http://localhost:3000. Point at your deployed app in production. */
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export interface ReserveInput {
  skuId: string;
  userId: string;
  idempotencyKey: string;
  qty?: number;
}

export interface Reservation {
  holdId: string;
  shardNo: number;
  idempotent: boolean;
  status: string;
}

export interface Order {
  orderId: string;
  idempotent: boolean;
  amountCents: number;
  paymentRef: string;
  status: string;
}

export interface Sku {
  id: string;
  eventId: string;
  name: string;
  priceCents: number;
  shardCount: number;
  remaining: number;
}

export class TesseraError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "TesseraError";
    this.status = status;
    this.body = body;
  }
}

/** Thrown when the requested units are gone. */
export class SoldOutError extends TesseraError {
  constructor(body: unknown) {
    super("sold out", 409, body);
    this.name = "SoldOutError";
  }
}

export class TesseraClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: TesseraClientOptions) {
    if (!opts.apiKey) throw new Error("TesseraClient requires an apiKey");
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? "http://localhost:3000").replace(/\/$/, "");
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  async reserve(input: ReserveInput): Promise<Reservation> {
    return this.request("POST", "/api/v1/reservations", input);
  }

  async confirm(holdId: string, opts: { paymentToken?: string } = {}): Promise<Order> {
    return this.request("POST", `/api/v1/reservations/${encodeURIComponent(holdId)}/confirm`, opts);
  }

  async inventory(skuId: string): Promise<{ skuId: string; unitsRemaining: number; shards: number }> {
    return this.request("GET", `/api/v1/inventory/${encodeURIComponent(skuId)}`);
  }

  async listSkus(): Promise<Sku[]> {
    const res = await this.request<{ data: Sku[] }>("GET", "/api/v1/skus");
    return res.data;
  }

  async createEvent(name: string): Promise<{ id: string; name: string }> {
    return this.request("POST", "/api/v1/events", { name });
  }

  async createSku(input: {
    eventId: string;
    name: string;
    priceCents: number;
    totalUnits: number;
    shardCount?: number;
  }): Promise<{ id: string }> {
    return this.request("POST", "/api/v1/skus", input);
  }

  private async request<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const text = await res.text();
    const parsed = text ? safeJson(text) : null;
    if (!res.ok) {
      if (res.status === 409) throw new SoldOutError(parsed);
      throw new TesseraError(`Tessera API ${res.status}`, res.status, parsed);
    }
    return parsed as T;
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
