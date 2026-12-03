import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { getPaginationParams } from "../../utils/pagination";
import { clearVenueCache } from "../venue/venue.cache";
import type { TReviewCreate, TReviewList } from "./review.validation";

const reviewSelect = {
  id: true,
  rating: true,
  comment: true,
  createdAt: true,
  player: { select: { profile: { select: { name: true, photoUrl: true } } } },
  booking: { select: { field: { select: { name: true } } } },
} satisfies Prisma.ReviewSelect;

// One review per COMPLETED booking, by the player who booked. The venue's
// average and count are updated in the same transaction (they drive the
// "top rated" sort), then the cached search results are dropped.
const create = async (playerId: string, input: TReviewCreate) => {
  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    select: {
      playerId: true,
      status: true,
      review: { select: { id: true } },
      field: { select: { venueId: true } },
    },
  });
  if (!booking || booking.playerId !== playerId) {
    throw new AppError(httpStatus.NOT_FOUND, "Booking not found");
  }
  if (booking.status !== "COMPLETED") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "You can review a booking only after you've played",
    );
  }
  if (booking.review) {
    throw new AppError(
      httpStatus.CONFLICT,
      "You already reviewed this booking",
    );
  }
  const venueId = booking.field.venueId;

  try {
    const review = await prisma.$transaction(async (tx) => {
      const created = await tx.review.create({
        data: {
          bookingId: input.bookingId,
          playerId,
          venueId,
          rating: input.rating,
          comment: input.comment || null,
        },
        select: reviewSelect,
      });
      const stats = await tx.review.aggregate({
        where: { venueId },
        _avg: { rating: true },
        _count: true,
      });
      await tx.venue.update({
        where: { id: venueId },
        data: {
          ratingAvg: Math.round((stats._avg.rating ?? 0) * 10) / 10,
          ratingCount: stats._count,
        },
      });
      return created;
    });
    await clearVenueCache();
    return { ...review, venueId };
  } catch (error) {
    // Two submits at once: the unique bookingId lets only one through.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        httpStatus.CONFLICT,
        "You already reviewed this booking",
      );
    }
    throw error;
  }
};

const listForVenue = async (venueId: string, query: TReviewList) => {
  const { page, limit, skip } = getPaginationParams(query);
  const venue = await prisma.venue.findFirst({
    where: { id: venueId, status: "APPROVED", deletedAt: null },
    select: { id: true },
  });
  if (!venue) throw new AppError(httpStatus.NOT_FOUND, "Venue not found");
  const where = { venueId };
  const [rows, total] = await prisma.$transaction([
    prisma.review.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      select: reviewSelect,
    }),
    prisma.review.count({ where }),
  ]);
  return { data: rows, meta: { page, limit, total } };
};

export const reviewService = { create, listForVenue };
