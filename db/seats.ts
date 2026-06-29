import { pool } from "./client";
import { withOccRetry } from "./occ";

/**
 * Reserved-seating data access. Each seat is its own row, so concurrent buyers
 * picking different seats never conflict. Two buyers grabbing the SAME seat
 * collide on one row, where the guarded UPDATE (+ OCC retry on DSQL) guarantees
 * exactly one wins — a double-booking is structurally impossible.
 */

export class SeatUnavailable extends Error {
  constructor() {
    super("seat unavailable");
    this.name = "SeatUnavailable";
  }
}

export interface Seat {
  id: string;
  section: string;
  rowLabel: string;
  seatNo: number;
  label: string;
  priceCents: number;
  status: "available" | "held" | "sold";
}

export async function getSeatMap(tenantId: string): Promise<{ skuName: string | null; seats: Seat[] }> {
  const nameRes = await pool.query<{ name: string }>(
    `SELECT name FROM skus WHERE tenant_id = $1 AND kind = 'seated' ORDER BY created_at LIMIT 1`,
    [tenantId],
  );
  const seatRes = await pool.query<{
    id: string;
    section: string;
    row_label: string;
    seat_no: number;
    label: string;
    price_cents: number;
    status: "available" | "held" | "sold";
  }>(
    // An expired hold reads as available (it can be re-grabbed).
    `SELECT id, section, row_label, seat_no, label, price_cents,
            CASE WHEN status = 'held' AND (held_until IS NULL OR held_until < now())
                 THEN 'available' ELSE status END AS status
       FROM seats
      WHERE tenant_id = $1
      ORDER BY section, row_label, seat_no`,
    [tenantId],
  );
  return {
    skuName: nameRes.rows[0]?.name ?? null,
    seats: seatRes.rows.map((s) => ({
      id: s.id,
      section: s.section,
      rowLabel: s.row_label,
      seatNo: s.seat_no,
      label: s.label,
      priceCents: s.price_cents,
      status: s.status,
    })),
  };
}

export interface SeatHold {
  seatId: string;
  holdId: string;
  label: string;
  amountCents: number;
  skuId: string;
}

/** Claim a seat: guarded, OCC-retried. Available or expired-hold seats only. */
export async function reserveSeatRow(
  tenantId: string,
  seatId: string,
  userId: string,
): Promise<SeatHold> {
  return withOccRetry(async () => {
    const r = await pool.query<{ hold_id: string; label: string; price_cents: number; sku_id: string }>(
      `UPDATE seats
          SET status = 'held', hold_id = gen_random_uuid(), held_by = $3,
              held_until = now() + interval '2 minutes'
        WHERE id = $1 AND tenant_id = $2
          AND (status = 'available' OR (status = 'held' AND held_until < now()))
        RETURNING hold_id, label, price_cents, sku_id`,
      [seatId, tenantId, userId],
    );
    if (!r.rowCount) throw new SeatUnavailable();
    return {
      seatId,
      holdId: r.rows[0].hold_id,
      label: r.rows[0].label,
      amountCents: r.rows[0].price_cents,
      skuId: r.rows[0].sku_id,
    };
  });
}

export interface SeatForConfirm {
  skuId: string;
  priceCents: number;
  status: string;
  holdId: string | null;
  heldBy: string | null;
  expired: boolean;
}

export async function getSeatForConfirm(
  tenantId: string,
  seatId: string,
): Promise<SeatForConfirm | null> {
  const r = await pool.query<{
    sku_id: string;
    price_cents: number;
    status: string;
    hold_id: string | null;
    held_by: string | null;
    expired: boolean;
  }>(
    `SELECT sku_id, price_cents, status, hold_id, held_by,
            (held_until IS NOT NULL AND held_until < now()) AS expired
       FROM seats WHERE id = $1 AND tenant_id = $2`,
    [seatId, tenantId],
  );
  if (!r.rowCount) return null;
  const s = r.rows[0];
  return {
    skuId: s.sku_id,
    priceCents: s.price_cents,
    status: s.status,
    holdId: s.hold_id,
    heldBy: s.held_by,
    expired: s.expired,
  };
}

/** Atomically claim a held seat as sold. Returns false if the hold was lost. */
export async function markSeatSold(
  tenantId: string,
  seatId: string,
  holdId: string,
  orderId: string,
): Promise<boolean> {
  return withOccRetry(async () => {
    const r = await pool.query(
      `UPDATE seats SET status = 'sold', order_id = $4
         WHERE id = $1 AND tenant_id = $2 AND hold_id = $3 AND status = 'held'`,
      [seatId, tenantId, holdId, orderId],
    );
    return (r.rowCount ?? 0) > 0;
  });
}

export async function createOrderForSeat(args: {
  tenantId: string;
  holdId: string;
  skuId: string;
  userId: string;
  amountCents: number;
  region: string | null;
}): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO orders (tenant_id, hold_id, sku_id, user_id, amount_cents, region)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [args.tenantId, args.holdId, args.skuId, args.userId, args.amountCents, args.region],
  );
  return r.rows[0].id;
}

/** Release expired seat holds back to available (called by the cron). */
export async function releaseExpiredSeats(limit = 500): Promise<number> {
  const expiredClient = await pool.connect();
  let expired;
  try {
    expired = await expiredClient.query<{ id: string }>(
      `SELECT id FROM seats WHERE status = 'held' AND held_until < now() LIMIT $1`,
      [limit],
    );
  } finally {
    expiredClient.release();
  }

  let released = 0;
  for (const seat of expired.rows) {
    await withOccRetry(async () => {
      const upd = await pool.query(
        `UPDATE seats SET status = 'available', hold_id = NULL, held_by = NULL, held_until = NULL
         WHERE id = $1 AND status = 'held'`,
        [seat.id],
      );
      released += upd.rowCount ?? 0;
    });
  }
  return released;
}
