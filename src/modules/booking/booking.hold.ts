import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { addDays, slotStart, todayInDhaka } from "../../utils/dhakaTime";

export const HOLD_MINUTES = 10;
export const BOOKING_WINDOW_DAYS = 14;

// An unpaid booking past its 10-minute hold still has its OccupiedSlot rows
// until something clears them. Instead of a cron job (Vercel has no long-running
// process), whoever reads or books those hours first runs this: the overdue
// holds become EXPIRED and their hours are free again. Pass the transaction
// client so the clean-up and the new booking happen together.
export const expireStaleHolds = async (
  tx: Prisma.TransactionClient,
  where: Prisma.BookingWhereInput = {},
) => {
  const stale = await tx.booking.findMany({
    where: {
      ...where,
      status: "PENDING_PAYMENT",
      expiresAt: { lt: new Date() },
    },
    select: { id: true },
  });
  if (stale.length === 0) return 0;
  const ids = stale.map((b) => b.id);
  // Status first: a payment may confirm one of these right now. The update skips
  // a booking that just became CONFIRMED, and the delete then frees the hours of
  // EXPIRED ones only, so a paid booking never loses its hours.
  await tx.booking.updateMany({
    where: { id: { in: ids }, status: "PENDING_PAYMENT" },
    data: { status: "EXPIRED" },
  });
  await tx.occupiedSlot.deleteMany({
    where: { booking: { id: { in: ids }, status: "EXPIRED" } },
  });
  return ids.length;
};

// The same clean-up on its own (before a list is read).
export const expireStaleHoldsNow = (where: Prisma.BookingWhereInput = {}) =>
  prisma.$transaction((tx) => expireStaleHolds(tx, where));

// Today up to 13 days ahead, inside opening hours, and not already started.
export const assertBookableHours = (
  venue: { openHour: number; closeHour: number },
  date: string,
  startHour: number,
  hours: number,
) => {
  const today = todayInDhaka();
  if (date < today || date > addDays(today, BOOKING_WINDOW_DAYS - 1)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `You can book from today up to ${BOOKING_WINDOW_DAYS - 1} days ahead`,
    );
  }
  if (startHour < venue.openHour || startHour + hours > venue.closeHour) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Those hours are outside the venue's opening hours",
    );
  }
  if (slotStart(date, startHour) <= new Date()) {
    throw new AppError(httpStatus.BAD_REQUEST, "That hour has already started");
  }
};

export const hourRange = (startHour: number, hours: number) =>
  Array.from({ length: hours }, (_, i) => startHour + i);
