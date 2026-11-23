import { z } from "zod";

const admin = z.object({
  range: z.enum(["7d", "30d", "12m"]).default("30d"),
});

const owner = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});

export type TAdminStatsQuery = z.infer<typeof admin>;
export type TOwnerStatsQuery = z.infer<typeof owner>;

export const statsValidation = { admin, owner };
