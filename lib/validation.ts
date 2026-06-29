import { z } from "zod";

export const ReserveSchema = z.object({
  skuId: z.string().uuid(),
  userId: z.string().min(1),
  idempotencyKey: z.string().min(1),
  qty: z.number().int().min(1).default(1),
  region: z.string().optional().nullable(),
});

export const ConfirmSchema = z.object({
  holdId: z.string().uuid(),
  paymentToken: z.string().optional(),
});

export const ReserveSeatSchema = z.object({
  seatId: z.string().uuid(),
  userId: z.string().min(1),
});

export const ConfirmSeatSchema = z.object({
  seatId: z.string().uuid(),
  holdId: z.string().uuid(),
  paymentToken: z.string().optional(),
  region: z.string().optional().nullable(),
});

export const CreateEventSchema = z.object({
  name: z.string().min(1).max(200),
});

export const CreateSkuSchema = z.object({
  eventId: z.string().uuid(),
  name: z.string().min(1).max(200),
  priceCents: z.number().int().min(0),
  shardCount: z.number().int().min(1).max(64),
  totalUnits: z.number().int().min(0),
});

export const CreateWebhookSchema = z.object({
  url: z.string().url(),
  events: z.string().optional(),
});

export const MintKeySchema = z.object({
  name: z.string().min(1).max(100),
});
