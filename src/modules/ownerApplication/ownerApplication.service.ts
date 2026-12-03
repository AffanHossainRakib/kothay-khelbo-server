import httpStatus from "http-status";
import config from "../../config";
import {
  sendAccountInviteEmail,
  sendApplicationUpdateEmail,
} from "../../emails";
import { AppError } from "../../errors/AppError";
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { getRedis } from "../../lib/redis";
import { jwtUtils } from "../../utils/jwt";
import { issueOtp, verifyOtp } from "../../utils/otp";
import { getPaginationParams } from "../../utils/pagination";
import { hashPassword } from "../../utils/password";
import { generateTempPassword } from "../../utils/tempPassword";
import { clearVenueCache } from "../venue/venue.cache";
import {
  deletePhotos,
  type TPhoto,
  uploadPhotos,
} from "../venue/venue.service";
import type { TVenueApproval } from "../venue/venue.validation";
import type {
  TApplicationList,
  TApplicationSubmit,
} from "./ownerApplication.validation";

const TOKEN_TYPE = "owner-application";
const TOKEN_MINUTES = 30;

type TDraftField = {
  name: string;
  sportId: string;
  basePrice: number;
  peakPrice: number;
};

// One account per email, and one open application per email. A rejected
// applicant may apply again.
const assertCanApply = async (email: string) => {
  const [user, pending] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
    prisma.ownerApplication.findFirst({
      where: { email, status: "PENDING" },
      select: { id: true },
    }),
  ]);
  if (user) {
    throw new AppError(
      httpStatus.CONFLICT,
      "This email already has a Kothay Khelbo account. Use a different email for your venue business.",
    );
  }
  if (pending) {
    throw new AppError(
      httpStatus.CONFLICT,
      "An application with this email is already waiting for review",
    );
  }
};

const requestOtp = async (email: string) => {
  await assertCanApply(email);
  await issueOtp("owner-application", email);
  return null;
};

// A short-lived token proves the email was verified. Its type means it can
// never be used as a login (the auth middleware only accepts "access").
const verify = async (email: string, otp: string) => {
  await verifyOtp("owner-application", email, otp);
  const applicationToken = jwtUtils.createToken(
    { type: TOKEN_TYPE, email },
    config.jwt_access_secret,
    `${TOKEN_MINUTES}m`,
  );
  return { applicationToken, expiresInMinutes: TOKEN_MINUTES };
};

const emailFromToken = (token: string | undefined) => {
  const result = token
    ? jwtUtils.verifyToken(token, config.jwt_access_secret)
    : null;
  if (!result?.success || result.data.type !== TOKEN_TYPE) {
    // 400, not 401: the web app treats a 401 as "your login ended" and logs
    // the visitor out, but this is only the application's own email check.
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Your email check has expired. Verify your email again.",
    );
  }
  return result.data.email as string;
};

// The area and every sport must exist, or the insert would fail with a vague
// foreign-key error.
const assertCatalogIds = async (areaId: string, sportIds: string[]) => {
  const unique = [...new Set(sportIds)];
  const [area, sports] = await Promise.all([
    prisma.area.findUnique({ where: { id: areaId }, select: { id: true } }),
    prisma.sport.count({ where: { id: { in: unique } } }),
  ]);
  if (!area) throw new AppError(httpStatus.BAD_REQUEST, "Choose a valid area");
  if (sports !== unique.length) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Choose a valid sport for every field",
    );
  }
};

const submit = async (
  token: string | undefined,
  { owner, venue }: TApplicationSubmit,
  files: Record<string, Express.Multer.File[]> | undefined,
) => {
  const email = emailFromToken(token);
  const licence = files?.tradeLicense ?? [];
  const photos = files?.photos ?? [];
  if (licence.length !== 1) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Upload a photo of your trade licence",
    );
  }
  if (photos.length === 0) {
    throw new AppError(httpStatus.BAD_REQUEST, "Add at least one venue photo");
  }
  // A double click sends this twice at the same moment, and both would pass the
  // check below. The lock lets one through; it clears itself if we crash.
  const redis = await getRedis();
  const lockKey = `owner-application-submit:${email}`;
  if (!(await redis.set(lockKey, "1", { NX: true, EX: 60 }))) {
    throw new AppError(
      httpStatus.CONFLICT,
      "Your application is already being sent",
    );
  }
  try {
    return await save(email, { owner, venue }, licence, photos);
  } finally {
    await redis.del(lockKey);
  }
};

const save = async (
  email: string,
  { owner, venue }: TApplicationSubmit,
  licence: Express.Multer.File[],
  photos: Express.Multer.File[],
) => {
  await assertCanApply(email);
  await assertCatalogIds(
    venue.areaId,
    venue.fields.map((f) => f.sportId),
  );

  const licenceFile = (await uploadPhotos(licence, "licences"))[0] as TPhoto;
  let venuePhotos: TPhoto[] = [];
  try {
    venuePhotos = await uploadPhotos(photos, "applications");
    const application = await prisma.ownerApplication.create({
      data: {
        email,
        name: owner.name,
        phone: owner.phone,
        tradeLicenseNumber: owner.tradeLicenseNumber,
        tradeLicenseUrl: licenceFile.url,
        tradeLicensePublicId: licenceFile.publicId,
        venueName: venue.name,
        venueDescription: venue.description,
        areaId: venue.areaId,
        address: venue.address,
        mapUrl: venue.mapUrl || null,
        rules: venue.rules,
        facilities: venue.facilities,
        openHour: venue.openHour,
        closeHour: venue.closeHour,
        venuePhotos,
        fields: venue.fields,
      },
      select: { id: true, status: true, createdAt: true },
    });
    try {
      await sendApplicationUpdateEmail(
        "received",
        { email, name: owner.name },
        venue.name,
      );
    } catch (error) {
      console.error("Application received email failed:", error);
    }
    return application;
  } catch (error) {
    await deletePhotos([licenceFile, ...venuePhotos]);
    throw error;
  }
};

const listSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  tradeLicenseNumber: true,
  tradeLicenseUrl: true,
  venueName: true,
  venueDescription: true,
  address: true,
  mapUrl: true,
  rules: true,
  venuePhotos: true,
  facilities: true,
  openHour: true,
  closeHour: true,
  fields: true,
  status: true,
  rejectionReason: true,
  reviewedAt: true,
  venueId: true,
  createdAt: true,
  area: { select: { id: true, name: true } },
} satisfies Prisma.OwnerApplicationSelect;

// Field drafts store sportId only; the admin panel needs the sport's name.
const withSportNames = async <T extends { fields: Prisma.JsonValue }>(
  rows: T[],
) => {
  const sports = await prisma.sport.findMany({
    select: { id: true, name: true },
  });
  const nameOf = new Map(sports.map((s) => [s.id, s.name]));
  return rows.map((row) => ({
    ...row,
    fields: (row.fields as TDraftField[]).map((f) => ({
      ...f,
      sportName: nameOf.get(f.sportId) ?? "Unknown sport",
    })),
  }));
};

// Pending first (enum order), then oldest first, so the queue is fair.
const list = async (query: TApplicationList) => {
  const { page, limit, skip } = getPaginationParams(query);
  const where = { status: query.status };
  const [rows, total] = await prisma.$transaction([
    prisma.ownerApplication.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      skip,
      take: limit,
      select: listSelect,
    }),
    prisma.ownerApplication.count({ where }),
  ]);
  return { data: await withSportNames(rows), meta: { page, limit, total } };
};

const getById = async (id: string) => {
  const row = await prisma.ownerApplication.findUnique({
    where: { id },
    select: listSelect,
  });
  if (!row) throw new AppError(httpStatus.NOT_FOUND, "Application not found");
  return (await withSportNames([row]))[0];
};

const alreadyDecided = () =>
  new AppError(
    httpStatus.CONFLICT,
    "This application has already been decided",
  );

// All or nothing: claim the application, create the owner, the approved venue
// and its fields, write the audit log and send the login email in ONE
// transaction. If any step (even the email) fails, nothing is saved.
const approve = async (id: string, adminId: string) => {
  const app = await prisma.ownerApplication.findUnique({ where: { id } });
  if (!app) throw new AppError(httpStatus.NOT_FOUND, "Application not found");
  if (app.status !== "PENDING") throw alreadyDecided();

  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);
  const fields = app.fields as TDraftField[];

  const result = await prisma.$transaction(
    async (tx) => {
      // Only one admin can win: a second approve finds no PENDING row.
      const claimed = await tx.ownerApplication.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: "APPROVED",
          reviewedById: adminId,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count === 0) throw alreadyDecided();
      if (
        await tx.user.findUnique({
          where: { email: app.email },
          select: { id: true },
        })
      ) {
        throw new AppError(
          httpStatus.CONFLICT,
          "This email now belongs to another account. Reject the application and ask the owner to apply with a different email.",
        );
      }

      const user = await tx.user.create({
        data: {
          email: app.email,
          password: passwordHash,
          role: "OWNER",
          signupMethod: "INVITED",
          mustChangePassword: true,
          profile: { create: { name: app.name, phone: app.phone } },
        },
        select: { id: true },
      });
      const venue = await tx.venue.create({
        data: {
          ownerId: user.id,
          name: app.venueName,
          description: app.venueDescription,
          areaId: app.areaId,
          address: app.address,
          mapUrl: app.mapUrl,
          rules: app.rules,
          photos: app.venuePhotos as Prisma.InputJsonValue,
          facilities: app.facilities,
          openHour: app.openHour,
          closeHour: app.closeHour,
          status: "APPROVED",
          minPrice: Math.min(...fields.map((f) => f.basePrice)),
          fields: { create: fields },
        },
        select: { id: true },
      });
      await tx.ownerApplication.update({
        where: { id },
        data: { userId: user.id, venueId: venue.id },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: "OWNER_APPROVED",
          entity: "OwnerApplication",
          entityId: id,
          meta: { userId: user.id, venueId: venue.id, email: app.email },
        },
      });
      // Last step on purpose: if the email can't be sent, the owner would never
      // get a password, so the whole approval rolls back.
      await sendAccountInviteEmail(
        "owner",
        { email: app.email, name: app.name },
        tempPassword,
        app.venueName,
      );
      return { userId: user.id, venueId: venue.id };
    },
    // Sending the email can take a few seconds; Prisma's default limit is 5 s.
    { timeout: 20_000, maxWait: 10_000 },
  );
  await clearVenueCache();
  return { id, status: "APPROVED" as const, ...result };
};

const reject = async (id: string, adminId: string, reason: string) => {
  const app = await prisma.ownerApplication.findUnique({
    where: { id },
    select: { status: true, email: true, name: true, venueName: true },
  });
  if (!app) throw new AppError(httpStatus.NOT_FOUND, "Application not found");

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.ownerApplication.updateMany({
      where: { id, status: "PENDING" },
      data: {
        status: "REJECTED",
        rejectionReason: reason,
        reviewedById: adminId,
        reviewedAt: new Date(),
      },
    });
    if (claimed.count === 0) throw alreadyDecided();
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: "OWNER_REJECTED",
        entity: "OwnerApplication",
        entityId: id,
        meta: { email: app.email, reason },
      },
    });
  });
  // The decision stands even if the email fails; the reason is saved.
  try {
    await sendApplicationUpdateEmail(
      "rejected",
      { email: app.email, name: app.name },
      app.venueName,
      reason,
    );
  } catch (error) {
    console.error("Application rejected email failed:", error);
  }
  return { id, status: "REJECTED" as const };
};

const decide = (
  id: string,
  adminId: string,
  { status, reason }: TVenueApproval,
) =>
  status === "APPROVED"
    ? approve(id, adminId)
    : reject(id, adminId, reason as string);

export const ownerApplicationService = {
  requestOtp,
  verify,
  submit,
  list,
  getById,
  decide,
};
