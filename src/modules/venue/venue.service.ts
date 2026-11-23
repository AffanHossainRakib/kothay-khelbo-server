import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import type { Prisma } from "../../generated/prisma/client";
import { deleteImage, uploadImage } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";
import { todayInDhaka } from "../../utils/dhakaTime";
import { getPaginationParams } from "../../utils/pagination";
import { cachedSearch, clearVenueCache } from "./venue.cache";
import { assertVenueOwner, buildVenueQuery } from "./venue.query";
import type {
  TVenueAdminList,
  TVenueApproval,
  TVenueCreate,
  TVenueSearch,
  TVenueUpdate,
} from "./venue.validation";

export type TPhoto = { url: string; publicId: string | null };

const activeFields = {
  where: { deletedAt: null },
  orderBy: { name: "asc" },
} as const;

// What a search result card needs.
const cardSelect = {
  id: true,
  name: true,
  address: true,
  photos: true,
  minPrice: true,
  ratingAvg: true,
  ratingCount: true,
  openHour: true,
  closeHour: true,
  area: { select: { name: true, slug: true } },
  fields: { ...activeFields, select: { sport: { select: { name: true } } } },
} satisfies Prisma.VenueSelect;

// The full venue: details page, owner's manage page, admin review panel.
const detailSelect = {
  id: true,
  name: true,
  description: true,
  address: true,
  mapUrl: true,
  photos: true,
  facilities: true,
  rules: true,
  openHour: true,
  closeHour: true,
  status: true,
  rejectionReason: true,
  minPrice: true,
  ratingAvg: true,
  ratingCount: true,
  createdAt: true,
  updatedAt: true,
  area: { select: { id: true, name: true, slug: true } },
  fields: {
    ...activeFields,
    select: {
      id: true,
      name: true,
      basePrice: true,
      peakPrice: true,
      sport: { select: { id: true, name: true, slug: true } },
    },
  },
} satisfies Prisma.VenueSelect;

// The card lists sports once each ("Football, Cricket"), not once per field.
const toCard = <T extends { fields: { sport: { name: string } }[] }>(
  venue: T,
) => {
  const { fields, ...rest } = venue;
  return {
    ...rest,
    fieldCount: fields.length,
    sports: [...new Set(fields.map((f) => f.sport.name))],
  };
};

// Uploads all photos; if any fails, removes the ones that did upload.
export const uploadPhotos = async (
  files: Express.Multer.File[],
  folder = "venues",
) => {
  const results = await Promise.allSettled(
    files.map((f) => uploadImage(f.buffer, folder)),
  );
  const uploaded = results.flatMap((r) =>
    r.status === "fulfilled" ? [r.value] : [],
  );
  if (uploaded.length < files.length) {
    await Promise.all(uploaded.map((p) => deleteImage(p.publicId)));
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      "Photo upload failed. Please try again.",
    );
  }
  return uploaded as TPhoto[];
};

export const deletePhotos = (photos: TPhoto[]) =>
  Promise.all(
    photos.flatMap((p) => (p.publicId ? [deleteImage(p.publicId)] : [])),
  );

const assertPhotoCount = (files: Express.Multer.File[] | undefined) => {
  if (!files?.length) {
    throw new AppError(httpStatus.BAD_REQUEST, "Add at least one photo");
  }
  return files;
};

// Venues with no free hour on a date: every active field's every remaining
// opening hour already has an OccupiedSlot row. For today, hours that have
// already started don't count (fromHour). One grouped SQL query instead of
// loading every slot.
const fullyBookedOn = async (date: string) => {
  const now = new Date();
  const fromHour =
    date === todayInDhaka(now) ? ((now.getUTCHours() + 6) % 24) + 1 : 0;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT v.id
    FROM venues v
    JOIN fields f ON f."venueId" = v.id AND f."deletedAt" IS NULL
    LEFT JOIN occupied_slots o
      ON o."fieldId" = f.id AND o.date = ${date}::date AND o.hour >= ${fromHour}
    WHERE v.status = 'APPROVED' AND v."deletedAt" IS NULL
    GROUP BY v.id, v."openHour", v."closeHour"
    HAVING COUNT(o.id) >= COUNT(DISTINCT f.id)
      * GREATEST(v."closeHour" - GREATEST(v."openHour", ${fromHour}), 0)`;
  return rows.map((r) => r.id);
};

const search = async (query: TVenueSearch) => {
  const { page, limit, skip } = getPaginationParams({
    page: query.page,
    limit: query.limit ?? 9,
  });
  const { value, hit } = await cachedSearch(
    { ...query, page, limit },
    async () => {
      const { where, orderBy } = buildVenueQuery(
        query,
        query.date ? await fullyBookedOn(query.date) : [],
      );
      const [venues, total] = await prisma.$transaction([
        prisma.venue.findMany({
          where,
          orderBy,
          skip,
          take: limit,
          select: cardSelect,
        }),
        prisma.venue.count({ where }),
      ]);
      return { data: venues.map(toCard), meta: { page, limit, total } };
    },
  );
  return { ...value, hit };
};

const getPublic = async (id: string) => {
  const venue = await prisma.venue.findFirst({
    where: { id, status: "APPROVED", deletedAt: null },
    select: detailSelect,
  });
  if (!venue) throw new AppError(httpStatus.NOT_FOUND, "Venue not found");
  return venue;
};

const getMine = async (ownerId: string) =>
  (
    await prisma.venue.findMany({
      where: { ownerId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: { ...cardSelect, status: true, rejectionReason: true },
    })
  ).map(toCard);

const getMineById = async (id: string, ownerId: string) => {
  const venue = await prisma.venue.findUnique({
    where: { id },
    select: { ...detailSelect, ownerId: true, deletedAt: true },
  });
  const {
    ownerId: _o,
    deletedAt: _d,
    ...rest
  } = assertVenueOwner(venue, ownerId);
  return rest;
};

// Pending first (enum order: PENDING, APPROVED, REJECTED), then newest.
const adminList = async (query: TVenueAdminList) => {
  const { page, limit, skip } = getPaginationParams(query);
  const where: Prisma.VenueWhereInput = {
    deletedAt: null,
    status: query.status,
    ...(query.searchTerm && {
      name: { contains: query.searchTerm, mode: "insensitive" },
    }),
  };
  const [data, total] = await prisma.$transaction([
    prisma.venue.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      skip,
      take: limit,
      select: {
        ...detailSelect,
        owner: {
          select: {
            email: true,
            profile: { select: { name: true, phone: true } },
          },
        },
      },
    }),
    prisma.venue.count({ where }),
  ]);
  return { data, meta: { page, limit, total } };
};

// A new venue starts PENDING: it goes public only after an admin approves it.
const create = async (
  ownerId: string,
  payload: TVenueCreate,
  files: Express.Multer.File[] | undefined,
) => {
  const photos = await uploadPhotos(assertPhotoCount(files));
  const { fields, ...venue } = payload;
  try {
    return await prisma.venue.create({
      data: {
        ...venue,
        ownerId,
        photos,
        minPrice: Math.min(...fields.map((f) => f.basePrice)),
        fields: { create: fields },
      },
      select: detailSelect,
    });
  } catch (error) {
    // The DB didn't take the venue, so don't leave its photos in Cloudinary.
    await deletePhotos(photos);
    throw error;
  }
};

// Fixing a rejected venue sends it back to the admin queue.
const update = async (id: string, ownerId: string, payload: TVenueUpdate) => {
  const venue = assertVenueOwner(
    await prisma.venue.findUnique({
      where: { id },
      select: {
        ownerId: true,
        deletedAt: true,
        status: true,
        openHour: true,
        closeHour: true,
      },
    }),
    ownerId,
  );
  // Only one of the two hours may be sent: check the pair it ends up as.
  const openHour = payload.openHour ?? venue.openHour;
  const closeHour = payload.closeHour ?? venue.closeHour;
  if (closeHour <= openHour || closeHour - openHour > 24) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Closing time must be after opening time, at most 24 hours later",
    );
  }

  const updated = await prisma.venue.update({
    where: { id },
    data: {
      ...payload,
      ...(venue.status === "REJECTED" && {
        status: "PENDING",
        rejectionReason: null,
      }),
    },
    select: detailSelect,
  });
  await clearVenueCache();
  return updated;
};

// Replaces every photo: upload the new ones → point the DB at them → delete the old ones.
const replacePhotos = async (
  id: string,
  ownerId: string,
  files: Express.Multer.File[] | undefined,
) => {
  const venue = assertVenueOwner(
    await prisma.venue.findUnique({
      where: { id },
      select: { ownerId: true, deletedAt: true, photos: true, status: true },
    }),
    ownerId,
  );
  const photos = await uploadPhotos(assertPhotoCount(files));
  try {
    const updated = await prisma.venue.update({
      where: { id },
      data: {
        photos,
        ...(venue.status === "REJECTED" && {
          status: "PENDING",
          rejectionReason: null,
        }),
      },
      select: detailSelect,
    });
    await deletePhotos(venue.photos as TPhoto[]);
    await clearVenueCache();
    return updated;
  } catch (error) {
    await deletePhotos(photos);
    throw error;
  }
};

// Soft delete: the row stays for old bookings and payments, but is hidden everywhere.
const remove = async (id: string, ownerId: string) => {
  assertVenueOwner(
    await prisma.venue.findUnique({
      where: { id },
      select: { ownerId: true, deletedAt: true },
    }),
    ownerId,
  );
  await prisma.venue.update({ where: { id }, data: { deletedAt: new Date() } });
  await clearVenueCache();
  return null;
};

// The status change and its audit-log row are saved together or not at all.
const setApproval = async (
  id: string,
  adminId: string,
  { status, reason }: TVenueApproval,
) => {
  const venue = await prisma.venue.findFirst({
    where: { id, deletedAt: null },
    select: { status: true },
  });
  if (!venue) throw new AppError(httpStatus.NOT_FOUND, "Venue not found");
  if (venue.status === status) {
    throw new AppError(
      httpStatus.CONFLICT,
      `This venue is already ${status.toLowerCase()}`,
    );
  }

  const [updated] = await prisma.$transaction([
    prisma.venue.update({
      where: { id },
      data: {
        status,
        rejectionReason: status === "REJECTED" ? reason : null,
      },
      select: detailSelect,
    }),
    prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: status === "APPROVED" ? "VENUE_APPROVED" : "VENUE_REJECTED",
        entity: "Venue",
        entityId: id,
        meta: { from: venue.status, to: status, reason: reason ?? null },
      },
    }),
  ]);
  await clearVenueCache();
  return updated;
};

export const venueService = {
  search,
  getPublic,
  getMine,
  getMineById,
  adminList,
  create,
  update,
  replacePhotos,
  remove,
  setApproval,
};
