import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { toSlug } from "../../utils/slug";
import { clearVenueCache } from "../venue/venue.cache";
import type { TCatalogUpsert } from "./catalog.validation";

// Areas and sports have the same shape (id, name, slug), so one service serves
// both. `kind` picks the table.
export type TCatalogKind = "area" | "sport";

const label = { area: "Area", sport: "Sport" } as const;

// Both delegates have identical methods for these calls; the cast lets one
// code path use either table.
const table = (kind: TCatalogKind) =>
  (kind === "area"
    ? prisma.area
    : prisma.sport) as unknown as typeof prisma.sport;

const approvedVenues = {
  where: { status: "APPROVED", deletedAt: null },
} as const;

// Areas include how many public venues each has (the home page shows it).
const list = (kind: TCatalogKind) =>
  kind === "area"
    ? prisma.area
        .findMany({
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            slug: true,
            _count: { select: { venues: approvedVenues } },
          },
        })
        .then((areas) =>
          areas.map(({ _count, ...a }) => ({
            ...a,
            venueCount: _count.venues,
          })),
        )
    : prisma.sport.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true },
      });

// Prisma error codes: P2002 = unique value taken, P2025 = row not found,
// P2003 = still referenced by another row (onDelete: Restrict).
const translate = (kind: TCatalogKind, error: unknown): never => {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      throw new AppError(httpStatus.CONFLICT, `${label[kind]} already exists`);
    }
    if (error.code === "P2025") {
      throw new AppError(httpStatus.NOT_FOUND, `${label[kind]} not found`);
    }
    if (error.code === "P2003") {
      throw new AppError(
        httpStatus.CONFLICT,
        `${label[kind]} is used by ${kind === "area" ? "venues" : "fields"} and can't be deleted`,
      );
    }
  }
  throw error;
};

const select = { id: true, name: true, slug: true } as const;

const create = (kind: TCatalogKind, { name }: TCatalogUpsert) =>
  table(kind)
    .create({ data: { name, slug: toSlug(name) }, select })
    .catch((e: unknown) => translate(kind, e));

const update = async (
  kind: TCatalogKind,
  id: string,
  { name }: TCatalogUpsert,
) => {
  const row = await table(kind)
    .update({ where: { id }, data: { name, slug: toSlug(name) }, select })
    .catch((e: unknown) => translate(kind, e));
  // Search results show area and sport names.
  await clearVenueCache();
  return row;
};

const remove = async (kind: TCatalogKind, id: string) => {
  await table(kind)
    .delete({ where: { id } })
    .catch((e: unknown) => translate(kind, e));
  return null;
};

export const catalogService = {
  list,
  create,
  update,
  remove,
};
