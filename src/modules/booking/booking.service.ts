import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import { Prisma } from "../../generated/prisma/client";
import type { Role } from "../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import {
  parseBusinessDate,
  slotStart,
  toDateString,
} from "../../utils/dhakaTime";
import { getPaginationParams } from "../../utils/pagination";
import { priceHours } from "../../utils/pricing";
import { clearVenueCache } from "../venue/venue.cache";
import { assertVenueOwner } from "../venue/venue.query";
import { isRefundable } from "./booking.cancel";
import {
  assertBookableHours,
  expireStaleHolds,
  expireStaleHoldsNow,
  HOLD_MINUTES,
  hourRange,
} from "./booking.hold";
import { assertTransition } from "./booking.state";
import type {
  TBookingCreate,
  TMyBookingList,
  TOwnerBookingList,
} from "./booking.validation";

const bookingSelect = {
  id: true,
  date: true,
  startHour: true,
  hours: true,
  amount: true,
  priceBreakdown: true,
  status: true,
  expiresAt: true,
  cancelledAt: true,
  cancelReason: true,
  createdAt: true,
  refund: { select: { status: true, amount: true } },
  review: { select: { id: true, rating: true } },
  field: {
    select: {
      id: true,
      name: true,
      sport: { select: { name: true } },
      venue: {
        select: {
          id: true,
          name: true,
          address: true,
          photos: true,
          area: { select: { name: true } },
        },
      },
    },
  },
} satisfies Prisma.BookingSelect;

// Dates go out as "YYYY-MM-DD" business dates, not UTC timestamps.
const toView = <T extends { date: Date }>(booking: T) => ({
  ...booking,
  date: toDateString(booking.date),
});

const create = async (playerId: string, input: TBookingCreate) => {
  const field = await prisma.field.findFirst({
    where: {
      id: input.fieldId,
      deletedAt: null,
      venue: { status: "APPROVED", deletedAt: null },
    },
    select: {
      basePrice: true,
      peakPrice: true,
      venue: { select: { openHour: true, closeHour: true } },
    },
  });
  if (!field) throw new AppError(httpStatus.NOT_FOUND, "Field not found");
  assertBookableHours(field.venue, input.date, input.startHour, input.hours);

  // Prices are worked out here, never taken from the browser.
  const { amount, breakdown } = priceHours(
    field,
    input.date,
    input.startHour,
    input.hours,
  );
  const date = parseBusinessDate(input.date);
  const hours = hourRange(input.startHour, input.hours);

  try {
    const booking = await prisma.$transaction(async (tx) => {
      // Free these hours if an earlier hold on them ran out unpaid.
      await expireStaleHolds(tx, {
        fieldId: input.fieldId,
        date,
        occupiedSlots: { some: { hour: { in: hours } } },
      });
      // The booking and one OccupiedSlot row per hour, together. If another
      // request took any of these hours first, the unique index on
      // (fieldId, date, hour) refuses the insert and nothing is saved.
      return tx.booking.create({
        data: {
          playerId,
          fieldId: input.fieldId,
          date,
          startHour: input.startHour,
          hours: input.hours,
          amount,
          priceBreakdown: breakdown,
          expiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000),
          occupiedSlots: {
            create: hours.map((hour) => ({
              fieldId: input.fieldId,
              date,
              hour,
            })),
          },
        },
        select: bookingSelect,
      });
    });
    await clearVenueCache();
    return toView(booking);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        httpStatus.CONFLICT,
        "That hour was just booked by someone else. Pick another time.",
      );
    }
    throw error;
  }
};

const listMine = async (playerId: string, query: TMyBookingList) => {
  await expireStaleHoldsNow({ playerId });
  const { page, limit, skip } = getPaginationParams(query);
  const where: Prisma.BookingWhereInput = { playerId, status: query.status };
  const [rows, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      orderBy: [{ date: "desc" }, { startHour: "desc" }],
      skip,
      take: limit,
      select: bookingSelect,
    }),
    prisma.booking.count({ where }),
  ]);
  return { data: rows.map(toView), meta: { page, limit, total } };
};

const listForOwner = async (ownerId: string, query: TOwnerBookingList) => {
  const venueFilter = { ownerId, ...(query.venueId && { id: query.venueId }) };
  await expireStaleHoldsNow({ field: { venue: venueFilter } });
  const { page, limit, skip } = getPaginationParams(query);
  const where: Prisma.BookingWhereInput = {
    status: query.status,
    fieldId: query.fieldId,
    ...(query.date && { date: parseBusinessDate(query.date) }),
    field: { venue: venueFilter },
  };
  const [rows, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      orderBy: [{ date: "desc" }, { startHour: "asc" }],
      skip,
      take: limit,
      select: {
        ...bookingSelect,
        player: {
          select: {
            email: true,
            profile: { select: { name: true, phone: true } },
          },
        },
      },
    }),
    prisma.booking.count({ where }),
  ]);
  return { data: rows.map(toView), meta: { page, limit, total } };
};

// The player who booked, the venue's owner, or any admin. Others get 404 (not
// 403), so booking ids can't be probed.
const getById = async (id: string, user: { id: string; role: Role }) => {
  await expireStaleHoldsNow({ id });
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: {
      ...bookingSelect,
      playerId: true,
      field: {
        select: {
          ...bookingSelect.field.select,
          venue: {
            select: {
              ...bookingSelect.field.select.venue.select,
              ownerId: true,
            },
          },
        },
      },
    },
  });
  const allowed =
    booking &&
    (user.role === "ADMIN" ||
      booking.playerId === user.id ||
      booking.field.venue.ownerId === user.id);
  if (!allowed) throw new AppError(httpStatus.NOT_FOUND, "Booking not found");
  return toView(booking);
};

// Owner records what happened: COMPLETED (played) or NO_SHOW, only after the
// first hour has started.
const setOwnerStatus = async (
  id: string,
  ownerId: string,
  status: "COMPLETED" | "NO_SHOW",
) => {
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: {
      status: true,
      date: true,
      startHour: true,
      field: {
        select: { venue: { select: { ownerId: true, deletedAt: true } } },
      },
    },
  });
  if (!booking) throw new AppError(httpStatus.NOT_FOUND, "Booking not found");
  assertVenueOwner(booking.field.venue, ownerId);
  assertTransition(booking.status, status);
  if (slotStart(toDateString(booking.date), booking.startHour) > new Date()) {
    throw new AppError(
      httpStatus.CONFLICT,
      "You can mark a booking only after it has started",
    );
  }
  // The status in `where`: if the player cancelled meanwhile, nothing matches (409).
  const updated = await prisma.booking.update({
    where: { id, status: booking.status },
    data: { status },
    select: bookingSelect,
  });
  return toView(updated);
};

// The player gives back an unpaid hold before it runs out.
const release = async (id: string, playerId: string) => {
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: { playerId: true, status: true, expiresAt: true },
  });
  if (!booking || booking.playerId !== playerId) {
    throw new AppError(httpStatus.NOT_FOUND, "Booking not found");
  }
  if (booking.status !== "PENDING_PAYMENT") {
    throw new AppError(
      httpStatus.CONFLICT,
      "Only an unpaid hold can be released. Paid bookings are cancelled from My bookings.",
    );
  }
  const updated = await prisma.$transaction(async (tx) => {
    // The status in `where`: if a payment confirmed it meanwhile, nothing
    // matches, the request fails with 409 and the paid hours stay.
    const released = await tx.booking.update({
      where: { id, status: "PENDING_PAYMENT" },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelReason: "Released before payment",
      },
      select: bookingSelect,
    });
    await tx.occupiedSlot.deleteMany({ where: { bookingId: id } });
    return released;
  });
  await clearVenueCache();
  return toView(updated);
};

// The player cancels a paid booking. 24 h or more before the start, a refund
// request goes to the admins; later, nothing is refunded. Either way the hours
// are freed in the same transaction, so they can be booked again at once.
const cancel = async (id: string, playerId: string, reason?: string) => {
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: {
      playerId: true,
      status: true,
      date: true,
      startHour: true,
      payment: { select: { status: true, amount: true } },
    },
  });
  if (!booking || booking.playerId !== playerId) {
    throw new AppError(httpStatus.NOT_FOUND, "Booking not found");
  }
  if (booking.status !== "CONFIRMED") {
    throw new AppError(
      httpStatus.CONFLICT,
      booking.status === "PENDING_PAYMENT"
        ? "This booking isn't paid yet. Release the hold instead."
        : "Only a confirmed booking can be cancelled",
    );
  }
  const date = toDateString(booking.date);
  if (slotStart(date, booking.startHour) <= new Date()) {
    throw new AppError(
      httpStatus.CONFLICT,
      "This booking has already started and can't be cancelled",
    );
  }
  const refund =
    isRefundable(date, booking.startHour) && booking.payment?.status === "PAID";

  const updated = await prisma.$transaction(async (tx) => {
    // Claim it first: of two cancels at once, only one still finds it CONFIRMED.
    await tx.booking.update({
      where: { id, status: "CONFIRMED" },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelReason: reason || "Cancelled by the player",
      },
    });
    await tx.occupiedSlot.deleteMany({ where: { bookingId: id } });
    if (refund) {
      await tx.refund.create({
        data: { bookingId: id, amount: booking.payment!.amount },
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: playerId,
        action: "BOOKING_CANCELLED",
        entity: "Booking",
        entityId: id,
        meta: { refundRequested: refund, reason: reason ?? null },
      },
    });
    return tx.booking.findUniqueOrThrow({
      where: { id },
      select: bookingSelect,
    });
  });
  await clearVenueCache();
  return { booking: toView(updated), refundRequested: refund };
};

export const bookingService = {
  cancel,
  create,
  listMine,
  listForOwner,
  getById,
  setOwnerStatus,
  release,
};
