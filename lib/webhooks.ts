import { createHmac } from "node:crypto";
import { pool } from "@/db/client";

/**
 * Outbound webhooks. Each delivery is signed with the endpoint's secret using
 * HMAC-SHA256 over the raw JSON body, so the receiver can verify authenticity
 * (header: `tessera-signature: sha256=<hex>`). Deliveries are best-effort and
 * logged to webhook_deliveries; failures never break the purchase flow.
 */

export type WebhookEvent =
  | "reservation.confirmed"
  | "reservation.expired"
  | "reservation.sold_out";

export function signPayload(secret: string, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

interface Endpoint {
  id: string;
  url: string;
  secret: string;
  events: string;
}

/** Send a sample event to one endpoint (the admin "Test" button) and log it. */
export async function testWebhook(
  tenantId: string,
  endpointId: string,
): Promise<{ delivered: boolean; statusCode: number | null }> {
  const res = await pool.query<Endpoint>(
    `SELECT id, url, secret, events FROM webhook_endpoints WHERE id = $1 AND tenant_id = $2`,
    [endpointId, tenantId],
  );
  if (!res.rowCount) throw new Error("endpoint not found");
  const ep = res.rows[0];

  const body = JSON.stringify({
    event: "reservation.confirmed",
    data: { test: true, holdId: "hold_test", orderId: "order_test", amountCents: 1234 },
    sentAt: new Date().toISOString(),
  });

  let statusCode: number | null = null;
  let status: "delivered" | "failed" = "failed";
  try {
    const r = await fetch(ep.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "tessera-signature": signPayload(ep.secret, body),
        "tessera-event": "reservation.confirmed",
      },
      body,
      signal: AbortSignal.timeout(5000),
    });
    statusCode = r.status;
    status = r.ok ? "delivered" : "failed";
  } catch (err) {
    console.error(`Failed to deliver webhook to ${ep.url}:`, err);
    status = "failed";
  }

  await pool
    .query(
      `INSERT INTO webhook_deliveries (tenant_id, endpoint_id, event, status, status_code)
       VALUES ($1, $2, $3, $4, $5)`,
      [tenantId, endpointId, "reservation.confirmed", status, statusCode],
    )
    .catch((err) => { console.error("Failed to record webhook delivery:", err); });

  return { delivered: status === "delivered", statusCode };
}

export async function deliverWebhook(
  tenantId: string,
  event: WebhookEvent,
  data: Record<string, unknown>,
): Promise<void> {
  let endpoints: Endpoint[];
  try {
    const res = await pool.query<Endpoint>(
      `SELECT id, url, secret, events
         FROM webhook_endpoints
        WHERE tenant_id = $1 AND active = true`,
      [tenantId],
    );
    endpoints = res.rows.filter((e) => e.events === "*" || e.events.split(",").includes(event));
  } catch (err) {
    console.error("Failed to query webhook endpoints:", err);
    return; // never let webhook lookup break the caller
  }

  await Promise.all(
    endpoints.map(async (ep) => {
      const body = JSON.stringify({ event, data, sentAt: new Date().toISOString() });
      let statusCode: number | null = null;
      let status: "delivered" | "failed" = "failed";
      try {
        const res = await fetch(ep.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "tessera-signature": signPayload(ep.secret, body),
            "tessera-event": event,
          },
          body,
          signal: AbortSignal.timeout(5000),
        });
        statusCode = res.status;
        status = res.ok ? "delivered" : "failed";
      } catch (err) {
        console.error(`Failed to deliver webhook to ${ep.url}:`, err);
        status = "failed";
      }
      pool
        .query(
          `INSERT INTO webhook_deliveries (tenant_id, endpoint_id, event, status, status_code)
           VALUES ($1, $2, $3, $4, $5)`,
          [tenantId, ep.id, event, status, statusCode],
        )
        .catch((err) => { console.error("Failed to record webhook delivery:", err); });
    }),
  );
}
