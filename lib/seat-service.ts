import { pool } from "@/db/client";
import {
  reserveSeatRow,
  getSeatForConfirm,
  markSeatSold,
  createOrderForSeat,
  SeatUnavailable,
} from "@/db/seats";
import { getPaymentProvider } from "@/lib/payments";
import { deliverWebhook } from "@/lib/webhooks";
import { PaymentDeclinedError, NotFoundError } from "@/lib/reservation-service";
import { recordPayment } from "@/lib/record-payment";

export { SeatUnavailable };

export interface ReserveSeatInput {
  tenantId: string;
  seatId: string;
  userId: string;
}

export async function reserveSeat(input: ReserveSeatInput) {
  return reserveSeatRow(input.tenantId, input.seatId, input.userId);
}

export interface ConfirmSeatInput {
  tenantId: string;
  seatId: string;
  holdId: string;
  paymentToken?: string;
  region?: string | null;
}

export async function confirmSeat(input: ConfirmSeatInput) {
  const seat = await getSeatForConfirm(input.tenantId, input.seatId);
  if (!seat) throw new NotFoundError("seat");
  if (seat.status !== "held" || seat.holdId !== input.holdId || seat.expired) {
    throw new Error("seat not confirmable (hold expired or already taken)");
  }

  // 1) capture payment
  const provider = getPaymentProvider();
  const payment = await provider.capture({
    amountCents: seat.priceCents,
    token: input.paymentToken,
    reference: input.holdId,
  });
  if (payment.status !== "succeeded") {
    await recordPayment(input.tenantId, input.holdId, null, seat.priceCents, provider.name, payment.ref, "failed");
    throw new PaymentDeclinedError();
  }

  // 2) create the order, then atomically claim the seat as sold
  let orderId: string;
  try {
    orderId = await createOrderForSeat({
      tenantId: input.tenantId,
      holdId: input.holdId,
      skuId: seat.skuId,
      userId: seat.heldBy ?? "guest",
      amountCents: seat.priceCents,
      region: input.region ?? null,
    });
    const claimed = await markSeatSold(input.tenantId, input.seatId, input.holdId, orderId);
    if (!claimed) {
      throw new SeatUnavailable();
    }
  } catch (err) {
    console.error(`Failed to confirm seat ${input.seatId}. Issuing refund.`, err);
    await provider.refund({ amountCents: seat.priceCents, reference: input.holdId });
    throw err;
  }

  // 3) record payment + webhook (best-effort)
  await recordPayment(input.tenantId, input.holdId, orderId, seat.priceCents, provider.name, payment.ref, "succeeded");
  void deliverWebhook(input.tenantId, "reservation.confirmed", {
    holdId: input.holdId,
    orderId,
    skuId: seat.skuId,
    seatId: input.seatId,
    amountCents: seat.priceCents,
  });

  return { orderId, amountCents: seat.priceCents };
}


