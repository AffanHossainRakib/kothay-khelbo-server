import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import type { BookingStatus } from "../../generated/prisma/enums";

// The only moves a booking can make. Everything else is refused (409).
//   PENDING_PAYMENT → CONFIRMED (paid) | EXPIRED (hold ran out) | CANCELLED (released)
//   CONFIRMED       → COMPLETED (played) | NO_SHOW | CANCELLED (feature 7)
//   EXPIRED         → CONFIRMED (payment arrived late and the hours were still free)
//   COMPLETED, NO_SHOW, CANCELLED are final.
const NEXT: Record<BookingStatus, BookingStatus[]> = {
  PENDING_PAYMENT: ["CONFIRMED", "EXPIRED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "NO_SHOW", "CANCELLED"],
  COMPLETED: [],
  NO_SHOW: [],
  CANCELLED: [],
  EXPIRED: ["CONFIRMED"],
};

export const canTransition = (from: BookingStatus, to: BookingStatus) =>
  NEXT[from].includes(to);

const LABEL: Record<BookingStatus, string> = {
  PENDING_PAYMENT: "waiting for payment",
  CONFIRMED: "confirmed",
  COMPLETED: "completed",
  NO_SHOW: "marked as a no-show",
  CANCELLED: "cancelled",
  EXPIRED: "expired",
};

export const assertTransition = (from: BookingStatus, to: BookingStatus) => {
  if (!canTransition(from, to)) {
    throw new AppError(
      httpStatus.CONFLICT,
      `This booking is ${LABEL[from]} and can't become ${LABEL[to]}`,
    );
  }
};
