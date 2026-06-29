import { pool } from "@/db/client";

export async function recordPayment(
  tenantId: string,
  holdId: string,
  orderId: string | null,
  amountCents: number,
  provider: string,
  ref: string,
  status: string,
): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO payments (tenant_id, hold_id, order_id, amount_cents, provider, provider_ref, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [tenantId, holdId, orderId, amountCents, provider, ref, status],
    );
  } catch (err) {
    console.error("Failed to record payment:", err);
  }
}
