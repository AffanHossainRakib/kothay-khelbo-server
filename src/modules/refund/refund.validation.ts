import { z } from "zod";

const list = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

// Rejecting needs a note the player will read; approving doesn't.
const decide = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]),
    note: z
      .string()
      .trim()
      .max(300, "Keep the note under 300 characters")
      .optional(),
  })
  .refine((d) => d.status === "APPROVED" || (d.note?.length ?? 0) >= 5, {
    path: ["note"],
    message: "Tell the player why (at least 5 characters)",
  });

const idParams = z.object({ id: z.uuid("Invalid id") });

export type TRefundList = z.infer<typeof list>;
export type TRefundDecision = z.infer<typeof decide>;

export const refundValidation = { list, decide, idParams };
