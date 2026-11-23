import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { addDays, slotStart } from "../../utils/dhakaTime";
import { getPaginationParams } from "../../utils/pagination";
import type { TAuditLogList } from "./auditLog.validation";

// Audit rows are written by the services that do the action (approvals,
// role changes, cancellations, refunds, commission). Here they're only read.
const list = async (query: TAuditLogList) => {
  const { page, limit, skip } = getPaginationParams(query);
  const where: Prisma.AuditLogWhereInput = {
    action: query.action,
    actorId: query.actorId,
    createdAt: {
      ...(query.from && { gte: slotStart(query.from, 0) }),
      // "to" includes that whole day: before the next Dhaka midnight.
      ...(query.to && { lt: slotStart(addDays(query.to, 1), 0) }),
    },
  };
  const [rows, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      select: {
        id: true,
        action: true,
        entity: true,
        entityId: true,
        meta: true,
        createdAt: true,
        actor: {
          select: {
            id: true,
            email: true,
            role: true,
            profile: { select: { name: true } },
          },
        },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);
  return { data: rows, meta: { page, limit, total } };
};

export const auditLogService = { list };
