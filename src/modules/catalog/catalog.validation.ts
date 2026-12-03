import { z } from "zod";

// Areas and sports are both just a name (the slug is made from it).
// The slug keeps only a-z and 0-9, so the name needs at least one of those.
const upsert = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/[a-z0-9]/i, "Write the name in English letters"),
});

const idParams = z.object({ id: z.uuid("Invalid id") });

export type TCatalogUpsert = z.infer<typeof upsert>;

export const catalogValidation = { upsert, idParams };
