import { z } from "zod";

// Areas and sports are both just a name (the slug is made from it).
const upsert = z.object({ name: z.string().trim().min(2).max(40) });

const idParams = z.object({ id: z.uuid("Invalid id") });

export type TCatalogUpsert = z.infer<typeof upsert>;

export const catalogValidation = { upsert, idParams };
