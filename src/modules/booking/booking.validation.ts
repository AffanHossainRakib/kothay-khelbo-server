import { z } from "zod";

// Same rules as the web app's lib/schemas/booking.ts. Keep them in step.

// A business date in Dhaka, "YYYY-MM-DD".
export const businessDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD")
  // Round-trip check: "2026-02-30" would otherwise roll over to 2 March.
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, "Invalid date");

const hour = z.number().int().min(0).max(29);

const create = z.object({
  fieldId: z.uuid("Choose a field"),
  date: businessDate,
  startHour: hour,
  hours: z
    .number()
    .int()
    .min(1, "Book at least 1 hour")
    .max(3, "Book at most 3 hours in a row"),
});

const STATUSES = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
  "EXPIRED",
] as const;

const page = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(STATUSES).optional(),
};

const myList = z.object(page);

const ownerList = z.object({
  ...page,
  date: businessDate.optional(),
  venueId: z.uuid().optional(),
  fieldId: z.uuid().optional(),
});

// Owners only record what happened after the game: played or didn't show.
const ownerStatus = z.object({ status: z.enum(["COMPLETED", "NO_SHOW"]) });

const idParams = z.object({ id: z.uuid("Invalid id") });

// Same rule as the web app's cancel dialog.
const cancel = z
  .object({
    reason: z
      .string()
      .trim()
      .max(200, "Keep the reason under 200 characters")
      .optional(),
  })
  // The body is optional: no body means no reason.
  .default({});

export type TBookingCreate = z.infer<typeof create>;
export type TMyBookingList = z.infer<typeof myList>;
export type TOwnerBookingList = z.infer<typeof ownerList>;

export const bookingValidation = {
  cancel,
  create,
  myList,
  ownerList,
  ownerStatus,
  idParams,
};
