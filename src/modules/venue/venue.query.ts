import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import type { Prisma } from "../../generated/prisma/client";
import type { TVenueSearch } from "./venue.validation";

// Pure: turns the validated search query into Prisma's where + orderBy, so the
// filter logic can be unit tested without a database.
// `fullyBooked`: venues with no free hour on the requested date (see
// venue.service.ts), left out of the results.
export const buildVenueQuery = (
  query: TVenueSearch,
  fullyBooked: string[] = [],
) => {
  const where: Prisma.VenueWhereInput = {
    status: "APPROVED",
    deletedAt: null,
  };

  if (query.searchTerm) {
    where.OR = [
      { name: { contains: query.searchTerm, mode: "insensitive" } },
      { address: { contains: query.searchTerm, mode: "insensitive" } },
    ];
  }
  if (query.area?.length) where.area = { slug: { in: query.area } };
  if (fullyBooked.length) where.id = { notIn: fullyBooked };

  // Sport and price are checked on the same field: "a football field that
  // costs 1,000-2,000", not "any football field and any field in that range".
  const fieldFilter: Prisma.FieldWhereInput = {};
  if (query.sport?.length) fieldFilter.sport = { slug: { in: query.sport } };
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    fieldFilter.basePrice = { gte: query.minPrice, lte: query.maxPrice };
  }
  // Always require at least one active field: a venue with none can't be booked.
  where.fields = { some: { deletedAt: null, ...fieldFilter } };

  const sortBy = query.sortBy ?? "rating";
  const orderBy: Prisma.VenueOrderByWithRelationInput[] =
    sortBy === "price"
      ? [{ minPrice: query.sortOrder ?? "asc" }]
      : sortBy === "rating"
        ? [{ ratingAvg: query.sortOrder ?? "desc" }, { ratingCount: "desc" }]
        : [{ createdAt: query.sortOrder ?? "desc" }];
  // A stable tie-breaker, so pages never repeat or skip a venue.
  orderBy.push({ id: "asc" });

  return { where, orderBy };
};

type TOwned = { ownerId: string; deletedAt: Date | null } | null;

// 404 when it doesn't exist (or was deleted), 403 when it's someone else's.
export const assertVenueOwner = <T extends TOwned>(
  venue: T,
  userId: string,
): NonNullable<T> => {
  if (!venue || venue.deletedAt) {
    throw new AppError(httpStatus.NOT_FOUND, "Venue not found");
  }
  if (venue.ownerId !== userId) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "This venue belongs to another owner",
    );
  }
  return venue as NonNullable<T>;
};
