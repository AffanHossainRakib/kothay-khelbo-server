import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import {
  addDays,
  isPeak,
  parseBusinessDate,
  slotStart,
  toDateString,
  todayInDhaka,
} from "../../utils/dhakaTime";
import {
  assertBookableHours,
  BOOKING_WINDOW_DAYS,
  expireStaleHolds,
  hourRange,
} from "../booking/booking.hold";
import { clearVenueCache } from "../venue/venue.cache";
import { assertVenueOwner } from "../venue/venue.query";
import type { TBlockCreate } from "./slot.validation";

export type TSlotStatus = "free" | "held" | "booked" | "blocked" | "past";

const fieldWithVenue = (id: string) =>
  prisma.field.findFirst({
    where: { id, deletedAt: null, venue: { deletedAt: null } },
    select: {
      id: true,
      name: true,
      basePrice: true,
      peakPrice: true,
      venue: {
        select: {
          ownerId: true,
          deletedAt: true,
          openHour: true,
          closeHour: true,
        },
      },
    },
  });

// Free slots aren't stored: every hour from opening to closing, minus the
// OccupiedSlot rows for that field and date. Holds that ran out are cleared
// first, so they show as free without any cron job.
const listSlots = async (fieldId: string, date: string) => {
  const field = await fieldWithVenue(fieldId);
  if (!field) throw new AppError(httpStatus.NOT_FOUND, "Field not found");
  const today = todayInDhaka();
  if (date < today || date > addDays(today, BOOKING_WINDOW_DAYS - 1)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Pick a date from today up to ${BOOKING_WINDOW_DAYS - 1} days ahead`,
    );
  }

  const day = parseBusinessDate(date);
  const taken = await prisma.$transaction(async (tx) => {
    await expireStaleHolds(tx, { fieldId, date: day });
    return tx.occupiedSlot.findMany({
      where: { fieldId, date: day },
      select: {
        hour: true,
        blockId: true,
        booking: { select: { status: true } },
      },
    });
  });
  const byHour = new Map(taken.map((t) => [t.hour, t]));
  const now = new Date();

  const slots = hourRange(
    field.venue.openHour,
    field.venue.closeHour - field.venue.openHour,
  ).map((hour) => {
    const row = byHour.get(hour);
    const peak = isPeak(date, hour);
    const status: TSlotStatus = row?.blockId
      ? "blocked"
      : row?.booking?.status === "PENDING_PAYMENT"
        ? "held"
        : row
          ? "booked"
          : slotStart(date, hour) <= now
            ? "past"
            : "free";
    return {
      hour,
      isPeak: peak,
      price: peak ? field.peakPrice : field.basePrice,
      status,
    };
  });
  return {
    fieldId,
    date,
    openHour: field.venue.openHour,
    closeHour: field.venue.closeHour,
    slots,
  };
};

const ownField = async (fieldId: string, ownerId: string) => {
  const field = await fieldWithVenue(fieldId);
  if (!field) throw new AppError(httpStatus.NOT_FOUND, "Field not found");
  assertVenueOwner(field.venue, ownerId);
  return field;
};

const blockSelect = {
  id: true,
  fieldId: true,
  date: true,
  startHour: true,
  hours: true,
  reason: true,
  note: true,
  createdAt: true,
} as const;

const toView = <T extends { date: Date }>(b: T) => ({
  ...b,
  date: toDateString(b.date),
});

// Same table as bookings, so a block and a booking can never share an hour.
const createBlock = async (
  fieldId: string,
  ownerId: string,
  input: TBlockCreate,
) => {
  const field = await ownField(fieldId, ownerId);
  assertBookableHours(field.venue, input.date, input.startHour, input.hours);
  const date = parseBusinessDate(input.date);
  const hours = hourRange(input.startHour, input.hours);

  try {
    const block = await prisma.$transaction(async (tx) => {
      await expireStaleHolds(tx, {
        fieldId,
        date,
        occupiedSlots: { some: { hour: { in: hours } } },
      });
      return tx.slotBlock.create({
        data: {
          fieldId,
          date,
          startHour: input.startHour,
          hours: input.hours,
          reason: input.reason,
          note: input.note,
          createdById: ownerId,
          occupiedSlots: {
            create: hours.map((hour) => ({ fieldId, date, hour })),
          },
        },
        select: blockSelect,
      });
    });
    await clearVenueCache();
    return toView(block);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        httpStatus.CONFLICT,
        "One of those hours is already booked, held or blocked",
      );
    }
    throw error;
  }
};

const listBlocks = async (fieldId: string, ownerId: string, from?: string) => {
  await ownField(fieldId, ownerId);
  const rows = await prisma.slotBlock.findMany({
    where: {
      fieldId,
      date: { gte: parseBusinessDate(from ?? todayInDhaka()) },
    },
    orderBy: [{ date: "asc" }, { startHour: "asc" }],
    select: blockSelect,
  });
  return rows.map(toView);
};

// Deleting the block cascades to its OccupiedSlot rows: the hours are free again.
const deleteBlock = async (id: string, ownerId: string) => {
  const block = await prisma.slotBlock.findUnique({
    where: { id },
    select: {
      field: {
        select: { venue: { select: { ownerId: true, deletedAt: true } } },
      },
    },
  });
  if (!block) throw new AppError(httpStatus.NOT_FOUND, "Block not found");
  assertVenueOwner(block.field.venue, ownerId);
  await prisma.slotBlock.delete({ where: { id } });
  await clearVenueCache();
  return null;
};

export const slotService = { listSlots, createBlock, listBlocks, deleteBlock };
