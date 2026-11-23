import { z } from "zod";
import { businessDate } from "../booking/booking.validation";

const slotsQuery = z.object({ date: businessDate });

const blockCreate = z.object({
  date: businessDate,
  startHour: z.number().int().min(0).max(29),
  hours: z.number().int().min(1).max(24),
  reason: z.enum(["MAINTENANCE", "OFFLINE_BOOKING"]),
  note: z.string().trim().max(100).optional(),
});

const blocksQuery = z.object({ from: businessDate.optional() });

const idParams = z.object({ id: z.uuid("Invalid id") });

export type TBlockCreate = z.infer<typeof blockCreate>;

export const slotValidation = {
  slotsQuery,
  blockCreate,
  blocksQuery,
  idParams,
};
