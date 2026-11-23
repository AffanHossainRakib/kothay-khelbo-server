import httpStatus from "http-status";
import { sendRefundDecisionEmail } from "../../emails";
import { AppError } from "../../errors/AppError";
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { toDateString } from "../../utils/dhakaTime";
import { getPaginationParams } from "../../utils/pagination";
import type { TRefundDecision, TRefundList } from "./refund.validation";

const refundSelect = {
  id: true,
  amount: true,
  status: true,
  adminNote: true,
  reviewedAt: true,
  createdAt: true,
  booking: {
    select: {
      id: true,
      status: true,
      date: true,
      startHour: true,
      hours: true,
      cancelledAt: true,
      cancelReason: true,
      payment: { select: { tranId: true } },
      player: { select: { email: true, profile: { select: { name: true } } } },
      field: { select: { name: true, venue: { select: { name: true } } } },
    },
  },
} satisfies Prisma.RefundSelect;

type TRow = Prisma.RefundGetPayload<{ select: typeof refundSelect }>;
const toView = (r: TRow) => ({
  ...r,
  booking: { ...r.booking, date: toDateString(r.booking.date) },
});

const list = async (query: TRefundList) => {
  const { page, limit, skip } = getPaginationParams(query);
  const where: Prisma.RefundWhereInput = { status: query.status };
  const [rows, total] = await prisma.$transaction([
    prisma.refund.findMany({
      where,
      // Oldest pending first: it has waited longest.
      orderBy: { createdAt: query.status === "PENDING" ? "asc" : "desc" },
      skip,
      take: limit,
      select: refundSelect,
    }),
    prisma.refund.count({ where }),
  ]);
  return { data: rows.map(toView), meta: { page, limit, total } };
};

// Approve: the payment becomes REFUNDED (the money itself is returned by hand
// in the sandbox). Reject: the note goes to the player. Both are audited.
const decide = async (id: string, adminId: string, input: TRefundDecision) => {
  const refund = await prisma.refund.findUnique({
    where: { id },
    select: { status: true, bookingId: true },
  });
  if (!refund) throw new AppError(httpStatus.NOT_FOUND, "Refund not found");
  if (refund.status !== "PENDING") {
    throw new AppError(httpStatus.CONFLICT, "This refund was already decided");
  }
  const approved = input.status === "APPROVED";

  const updated = await prisma.$transaction(async (tx) => {
    // Only a still-PENDING row changes, so two admins can't both decide it.
    const { count } = await tx.refund.updateMany({
      where: { id, status: "PENDING" },
      data: {
        status: input.status,
        adminNote: input.note || null,
        reviewedById: adminId,
        reviewedAt: new Date(),
      },
    });
    if (count === 0) {
      throw new AppError(
        httpStatus.CONFLICT,
        "This refund was already decided",
      );
    }
    if (approved) {
      await tx.payment.update({
        where: { bookingId: refund.bookingId },
        data: { status: "REFUNDED" },
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: approved ? "REFUND_APPROVED" : "REFUND_REJECTED",
        entity: "Refund",
        entityId: id,
        meta: { bookingId: refund.bookingId, note: input.note ?? null },
      },
    });
    return tx.refund.findUniqueOrThrow({ where: { id }, select: refundSelect });
  });

  const b = updated.booking;
  try {
    await sendRefundDecisionEmail(approved, {
      email: b.player.email,
      name: b.player.profile?.name ?? "there",
      venue: b.field.venue.name,
      field: b.field.name,
      date: b.date,
      startHour: b.startHour,
      hours: b.hours,
      amount: updated.amount,
      tranId: b.payment?.tranId ?? "",
      note: input.note,
    });
  } catch (error) {
    console.error(`Refund ${id}: email not sent`, error);
  }
  return toView(updated);
};

export const refundService = { list, decide };
