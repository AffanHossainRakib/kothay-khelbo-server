import { z } from "zod";
import { businessDate } from "../booking/booking.validation";
import { fieldValidation } from "../field/field.validation";

// Same rules as the web app's lib/schemas/venue.ts. Keep them in step.

export const FACILITIES = [
  "Floodlights",
  "Parking",
  "Washroom",
  "Changing room",
  "Drinking water",
  "Seating",
  "Cafeteria",
  "First aid",
] as const;

const hour = z.number().int();

// Opening hours repeat every day. closeHour may pass midnight (up to 30 = 6 AM
// next day), but a venue is open at most 24 hours.
export const hoursRule = (v: { openHour?: number; closeHour?: number }) =>
  v.openHour === undefined ||
  v.closeHour === undefined ||
  (v.closeHour > v.openHour && v.closeHour - v.openHour <= 24);

const hoursIssue = {
  path: ["closeHour"],
  message: "Closing time must be after opening time, at most 24 hours later",
};

const venueFields = {
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().max(1000).optional(),
  areaId: z.uuid("Choose an area"),
  address: z.string().trim().min(5).max(200),
  // http(s) only: the link is shown on the venue page, so no javascript: URLs.
  // "" clears it.
  mapUrl: z
    .url({
      protocol: /^https?$/,
      message: "Enter a full link starting with https://",
    })
    .or(z.literal(""))
    .optional(),
  facilities: z.array(z.enum(FACILITIES)).max(FACILITIES.length),
  rules: z.string().trim().max(1000).optional(),
  openHour: hour.min(0).max(23),
  closeHour: hour.min(1).max(30),
};

// POST /venues: the multipart `data` part (JSON), photos come as files.
const create = z
  .object({
    ...venueFields,
    // Default only on create: on update a missing list means "leave as is".
    facilities: venueFields.facilities.default([]),
    fields: z
      .array(fieldValidation.create)
      .min(1, "Add at least one field")
      .max(10, "A venue can have at most 10 fields"),
  })
  .refine(hoursRule, hoursIssue);

const update = z
  .object(venueFields)
  .partial()
  .refine(hoursRule, hoursIssue)
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

const approval = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]),
    reason: z.string().trim().min(5).max(300).optional(),
  })
  .refine((v) => v.status === "APPROVED" || v.reason, {
    path: ["reason"],
    message: "Give a reason when rejecting",
  });

// Comma-separated slugs: ?area=rampura,wari
const slugList = z
  .string()
  .trim()
  .transform((s) => s.split(",").filter(Boolean))
  .optional();

const money = z.coerce.number().int().min(0).max(100_000).optional();

const pageQuery = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  searchTerm: z.string().trim().max(80).optional(),
};

const search = z
  .object({
    ...pageQuery,
    sortBy: z.enum(["price", "rating", "newest"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
    area: slugList,
    sport: slugList,
    minPrice: money,
    maxPrice: money,
    // Only venues with at least one free hour on this business date.
    date: businessDate.optional(),
  })
  .refine(
    (v) =>
      v.minPrice === undefined ||
      v.maxPrice === undefined ||
      v.minPrice <= v.maxPrice,
    { path: ["maxPrice"], message: "Max price must be at least min price" },
  );

const adminList = z.object({
  ...pageQuery,
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

const idParams = z.object({ id: z.uuid("Invalid id") });

export type TVenueCreate = z.infer<typeof create>;
export type TVenueUpdate = z.infer<typeof update>;
export type TVenueApproval = z.infer<typeof approval>;
export type TVenueSearch = z.infer<typeof search>;
export type TVenueAdminList = z.infer<typeof adminList>;

export const venueValidation = {
  create,
  update,
  approval,
  search,
  adminList,
  idParams,
};
