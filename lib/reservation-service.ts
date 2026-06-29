import { pool } from "@/db/client";
import {
  reserve,
  confirm,
  skuBelongsToTenant,
  getHoldForTenant,
} from "@/db/reservations";
import { SoldOut } from "@/db/occ";
import { getPaymentProvider } from "@/lib/payments";
import { deliverWebhook } from "@/lib/webhooks";
import { recordPayment } from "@/lib/record-payment";

/**
 * Orchestration layer. Both the first-party storefront routes and the public
 * v1 API call through here, so tenant scoping, payments and webhooks behave
 * identically no matter who initiates the purchase.
 */

export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`);
    this.name = "NotFoundError";
  }
}
export class PaymentDeclinedError extends Error {
  constructor() {
    super("payment declined");
    this.name = "PaymentDeclinedError";
  }
}
export { SoldOut };

export interface CreateReservationInput {
  tenantId: string;
  skuId: string;
  userId: string;
  idempotencyKey: string;
  qty?: number;
  region?: string | null;
}

export async function createReservation(input: CreateReservationInput) {
  const owns = await skuBelongsToTenant(input.skuId, input.tenantId);
  if (!owns) throw new NotFoundError("sku");
  return reserve({
    skuId: input.skuId,
    userId: input.userId,
    idempotencyKey: input.idempotencyKey,
    qty: input.qty,
    region: input.region ?? null,
  });
}

export interface ConfirmReservationInput {
  tenantId: string;
  holdId: string;
  paymentToken?: string;
}

export interface ConfirmReservationResult {
  orderId: string;
  idempotent: boolean;
  amountCents: number;
  paymentRef: string;
}

export async function confirmReservation(
  input: ConfirmReservationInput,
): Promise<ConfirmReservationResult> {
  const hold = await getHoldForTenant(input.holdId, input.tenantId);
  if (!hold) throw new NotFoundError("hold");
  if (hold.status !== "held" || hold.expired) {
    throw new Error(`hold not confirmable (status=${hold.status}, expired=${hold.expired})`);
  }

  // 1) Capture payment BEFORE creating the order. A decline aborts the purchase.
  const provider = getPaymentProvider();
  const payment = await provider.capture({
    amountCents: hold.amountCents,
    token: input.paymentToken,
    reference: input.holdId,
  });
  if (payment.status !== "succeeded") {
    await recordPayment(input.tenantId, input.holdId, null, hold.amountCents, provider.name, payment.ref, "failed");
    throw new PaymentDeclinedError();
  }

  // 2) Atomically convert the hold into an order (idempotent on the DSQL side).
  let order;
  try {
    order = await confirm(input.holdId);
  } catch (err) {
    // If confirmation fails (e.g., hold expired while capturing payment, or DB error),
    // we must refund the captured payment.
    console.error(`Failed to confirm hold ${input.holdId}. Issuing refund.`, err);
    await provider.refund({ amountCents: hold.amountCents, reference: input.holdId });
    throw new Error("reservation confirmation failed after payment");
  }

  // 3) Record payment + fire webhook (best-effort; never breaks the response).
  await recordPayment(input.tenantId, input.holdId, order.orderId, hold.amountCents, provider.name, payment.ref, "succeeded");
  void deliverWebhook(input.tenantId, "reservation.confirmed", {
    holdId: input.holdId,
    orderId: order.orderId,
    skuId: hold.skuId,
    amountCents: hold.amountCents,
  });

  return {
    orderId: order.orderId,
    idempotent: order.idempotent,
    amountCents: hold.amountCents,
    paymentRef: payment.ref,
  };
}


