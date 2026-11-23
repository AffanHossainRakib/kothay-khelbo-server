import { z } from "zod";

// Same rule as the web app's lib/schemas/settings.ts: a whole percent, 0-50.
const commission = z.object({
  commissionPercent: z
    .number()
    .int("Use a whole number")
    .min(0, "At least 0%")
    .max(50, "At most 50%"),
});

export const settingValidation = { commission };
