import { z } from "zod";

// Same rules as the web app's lib/schemas/review.ts. Keep them in step.
const create = z.object({
  bookingId: z.uuid("Choose a booking"),
  rating: z
    .number()
    .int("Pick 1 to 5 stars")
    .min(1, "Pick 1 to 5 stars")
    .max(5, "Pick 1 to 5 stars"),
  comment: z
    .string()
    .trim()
    .max(500, "Keep the comment under 500 characters")
    .optional(),
});

const list = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export type TReviewCreate = z.infer<typeof create>;
export type TReviewList = z.infer<typeof list>;

export const reviewValidation = { create, list };
