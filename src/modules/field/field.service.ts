import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { clearVenueCache } from "../venue/venue.cache";
import { assertVenueOwner } from "../venue/venue.query";
import type { TFieldCreate, TFieldUpdate } from "./field.validation";
import { priceRule } from "./field.validation";

const MAX_FIELDS = 10;

const fieldSelect = {
  id: true,
  venueId: true,
  name: true,
  basePrice: true,
  peakPrice: true,
  sport: { select: { id: true, name: true, slug: true } },
} as const;

// venue.minPrice = cheapest active base price, so search can sort by price.
// Runs in the same transaction as the field change.
const refreshMinPrice = async (
  tx: Prisma.TransactionClient,
  venueId: string,
) => {
  const { _min } = await tx.field.aggregate({
    where: { venueId, deletedAt: null },
    _min: { basePrice: true },
  });
  await tx.venue.update({
    where: { id: venueId },
    data: { minPrice: _min.basePrice },
  });
};

// Loads a field with its venue's owner and checks the caller owns it.
const getOwnField = async (id: string, ownerId: string) => {
  const field = await prisma.field.findUnique({
    where: { id },
    select: {
      venueId: true,
      basePrice: true,
      peakPrice: true,
      deletedAt: true,
      venue: { select: { ownerId: true, deletedAt: true } },
    },
  });
  if (!field || field.deletedAt) {
    throw new AppError(httpStatus.NOT_FOUND, "Field not found");
  }
  assertVenueOwner(field.venue, ownerId);
  return field;
};

const create = async (
  venueId: string,
  ownerId: string,
  payload: TFieldCreate,
) => {
  assertVenueOwner(
    await prisma.venue.findUnique({
      where: { id: venueId },
      select: { ownerId: true, deletedAt: true },
    }),
    ownerId,
  );
  const count = await prisma.field.count({
    where: { venueId, deletedAt: null },
  });
  if (count >= MAX_FIELDS) {
    throw new AppError(
      httpStatus.CONFLICT,
      `A venue can have at most ${MAX_FIELDS} fields`,
    );
  }

  const field = await prisma.$transaction(async (tx) => {
    const created = await tx.field.create({
      data: { ...payload, venueId },
      select: fieldSelect,
    });
    await refreshMinPrice(tx, venueId);
    return created;
  });
  await clearVenueCache();
  return field;
};

const update = async (id: string, ownerId: string, payload: TFieldUpdate) => {
  const field = await getOwnField(id, ownerId);
  // Only one price may be sent: check it against the saved other one.
  if (!priceRule({ ...field, ...payload })) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Peak price must be at least the regular price",
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.field.update({
      where: { id },
      data: payload,
      select: fieldSelect,
    });
    await refreshMinPrice(tx, field.venueId);
    return saved;
  });
  await clearVenueCache();
  return updated;
};

// Soft delete. A venue must keep at least one field, or nobody could book it.
const remove = async (id: string, ownerId: string) => {
  const field = await getOwnField(id, ownerId);
  const count = await prisma.field.count({
    where: { venueId: field.venueId, deletedAt: null },
  });
  if (count <= 1) {
    throw new AppError(
      httpStatus.CONFLICT,
      "A venue needs at least one field. Add another before removing this one.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.field.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await refreshMinPrice(tx, field.venueId);
  });
  await clearVenueCache();
  return null;
};

export const fieldService = { create, update, remove };
