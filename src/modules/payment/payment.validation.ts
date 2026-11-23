import { z } from "zod";

const initiate = z.object({ bookingId: z.uuid("Choose a booking") });

const STATUSES = [
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
] as const;

const myList = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(STATUSES).optional(),
});

const adminList = myList.extend({
  searchTerm: z.string().trim().max(100).optional(),
});

const tranIdParams = z.object({
  tranId: z.string().regex(/^KK-\d{8}-[0-9A-F]{6}$/, "Invalid transaction id"),
});

export type TPaymentList = z.infer<typeof adminList>;

export const paymentValidation = { initiate, myList, adminList, tranIdParams };
