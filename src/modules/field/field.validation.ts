import { z } from "zod";

// Same rules as the web app's lib/schemas/venue.ts. Keep them in step.

const price = z.number().int().min(100).max(50_000);

// Peak hours (6 PM to closing, all day Fri/Sat) never cost less than regular ones.
export const priceRule = (v: { basePrice?: number; peakPrice?: number }) =>
  v.basePrice === undefined ||
  v.peakPrice === undefined ||
  v.peakPrice >= v.basePrice;

const priceIssue = {
  path: ["peakPrice"],
  message: "Peak price must be at least the regular price",
};

const fieldShape = {
  name: z.string().trim().min(1).max(40),
  sportId: z.uuid("Choose a sport"),
  basePrice: price,
  peakPrice: price,
};

const create = z.object(fieldShape).refine(priceRule, priceIssue);

// Partial: the service re-checks the price rule against the saved values.
const update = z
  .object(fieldShape)
  .partial()
  .refine(priceRule, priceIssue)
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

const venueParams = z.object({ venueId: z.uuid("Invalid venue id") });

export type TFieldCreate = z.infer<typeof create>;
export type TFieldUpdate = z.infer<typeof update>;

export const fieldValidation = { create, update, venueParams };
