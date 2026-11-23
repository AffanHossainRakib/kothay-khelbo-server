import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

// Used when the settings row is missing (it's seeded, so only on a fresh DB).
const DEFAULT_COMMISSION = 10;

// Each payment copies the rate when it starts, so a change here only affects
// payments made afterwards.
export const getCommissionPercent = async () =>
  (await prisma.setting.findUnique({ where: { id: 1 } }))?.commissionPercent ??
  DEFAULT_COMMISSION;

const getCommission = async () => ({
  commissionPercent: await getCommissionPercent(),
});

const setCommission = async (actorId: string, commissionPercent: number) => {
  const from = await getCommissionPercent();
  if (from === commissionPercent) {
    throw new AppError(
      httpStatus.CONFLICT,
      `The commission is already ${from}%`,
    );
  }
  const [setting] = await prisma.$transaction([
    prisma.setting.upsert({
      where: { id: 1 },
      create: { id: 1, commissionPercent },
      update: { commissionPercent },
      select: { commissionPercent: true, updatedAt: true },
    }),
    prisma.auditLog.create({
      data: {
        actorId,
        action: "COMMISSION_CHANGED",
        entity: "Setting",
        entityId: "1",
        meta: { from, to: commissionPercent },
      },
    }),
  ]);
  return setting;
};

export const settingService = { getCommission, setCommission };
