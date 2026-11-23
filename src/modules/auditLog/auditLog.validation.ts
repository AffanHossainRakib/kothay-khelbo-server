import { z } from "zod";
import { AuditAction } from "../../generated/prisma/enums";
import { businessDate } from "../booking/booking.validation";

// GET /audit-logs: from/to are Dhaka business dates, both included.
const list = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  action: z.enum(AuditAction).optional(),
  actorId: z.uuid().optional(),
  from: businessDate.optional(),
  to: businessDate.optional(),
});

export type TAuditLogList = z.infer<typeof list>;

export const auditLogValidation = { list };
