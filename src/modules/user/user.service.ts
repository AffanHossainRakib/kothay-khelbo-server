import httpStatus from "http-status";
import { isDemoEmail } from "../../constants/demoAccounts";
import { sendAccountInviteEmail } from "../../emails";
import { AppError } from "../../errors/AppError";
import type { Prisma } from "../../generated/prisma/client";
import type { Role, UserStatus } from "../../generated/prisma/enums";
import { deleteImage, uploadImage } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";
import { getPaginationParams } from "../../utils/pagination";
import { hashPassword } from "../../utils/password";
import { generateTempPassword } from "../../utils/tempPassword";
import type {
  TCreateAdminPayload,
  TUpdateMePayload,
  TUserList,
} from "./user.validation";

// The only user fields the API ever returns. The password hash is never selected.
export const userPublicSelect = {
  id: true,
  email: true,
  role: true,
  status: true,
  signupMethod: true,
  mustChangePassword: true,
  createdAt: true,
  profile: { select: { name: true, phone: true, photoUrl: true } },
} as const;

// The hash is read only to answer "does this account have a password?", then dropped.
// hasPassword decides between "change password" and "set password" on the profile page.
const getMe = async (userId: string) => {
  const found = await prisma.user.findUnique({
    where: { id: userId },
    select: { ...userPublicSelect, password: true },
  });
  if (!found) throw new AppError(httpStatus.NOT_FOUND, "User not found");
  const { password, ...user } = found;
  return {
    ...user,
    hasPassword: Boolean(password),
    isDemo: isDemoEmail(user.email),
  };
};

// Order matters: upload the new photo → point the DB at it → delete the old one.
// A failed upload leaves everything as it was; a failed delete only leaves an
// orphan file in Cloudinary (harmless, logged in deleteImage).
const updateMe = async (
  userId: string,
  payload: TUpdateMePayload,
  file?: Express.Multer.File,
) => {
  if (!file && payload.name === undefined && payload.phone === undefined) {
    throw new AppError(httpStatus.BAD_REQUEST, "Nothing to update");
  }

  const previous = file
    ? await prisma.profile.findUnique({
        where: { userId },
        select: { photoPublicId: true },
      })
    : null;
  const photo = file ? await uploadImage(file.buffer, "profiles") : null;

  try {
    await prisma.profile.update({
      where: { userId },
      data: {
        name: payload.name,
        phone: payload.phone,
        ...(photo && { photoUrl: photo.url, photoPublicId: photo.publicId }),
      },
    });
  } catch (error) {
    // The DB didn't take the new photo, so don't leave it behind in Cloudinary.
    if (photo) await deleteImage(photo.publicId);
    throw error;
  }

  // A Google photo has no publicId: nothing of ours to delete.
  if (photo && previous?.photoPublicId)
    await deleteImage(previous.photoPublicId);

  return getMe(userId);
};

// Same all-or-nothing pattern as approving an owner: the account, the audit
// row and the email with the temporary password succeed together or not at all.
const createAdmin = async (actorId: string, payload: TCreateAdminPayload) => {
  const taken = await prisma.user.findUnique({
    where: { email: payload.email },
    select: { id: true },
  });
  if (taken) {
    throw new AppError(
      httpStatus.CONFLICT,
      "An account with this email already exists",
    );
  }
  const tempPassword = generateTempPassword();
  const password = await hashPassword(tempPassword);

  return prisma.$transaction(
    async (tx) => {
      const admin = await tx.user.create({
        data: {
          email: payload.email,
          password,
          role: "ADMIN",
          signupMethod: "INVITED",
          mustChangePassword: true,
          profile: { create: { name: payload.name, phone: payload.phone } },
        },
        select: userPublicSelect,
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: "ADMIN_CREATED",
          entity: "User",
          entityId: admin.id,
          meta: { email: admin.email },
        },
      });
      await sendAccountInviteEmail(
        "admin",
        { email: payload.email, name: payload.name },
        tempPassword,
      );
      return admin;
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
};

// ---- Admin user management (feature 8)

const list = async (query: TUserList) => {
  const { page, limit, skip, sortBy, sortOrder } = getPaginationParams(query);
  const term = query.searchTerm;
  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    role: query.role,
    status: query.status,
    ...(term && {
      OR: [
        { email: { contains: term, mode: "insensitive" } },
        { profile: { name: { contains: term, mode: "insensitive" } } },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
      select: userPublicSelect,
    }),
    prisma.user.count({ where }),
  ]);
  return {
    data: rows.map((u) => ({ ...u, isDemo: isDemoEmail(u.email) })),
    meta: { page, limit, total },
  };
};

const getById = async (id: string) => {
  const user = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: {
      ...userPublicSelect,
      _count: { select: { bookings: true, venues: true, reviews: true } },
    },
  });
  if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");
  return { ...user, isDemo: isDemoEmail(user.email) };
};

// Shared guard: an admin can't change their own account (no locking yourself
// out) or the demo accounts (they must keep working for reviewers).
const findChangeable = async (id: string, actorId: string) => {
  if (id === actorId) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "You can't change your own account here",
    );
  }
  const user = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: { email: true, role: true, status: true },
  });
  if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");
  if (isDemoEmail(user.email)) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Demo accounts can't be changed. They stay open for reviewers.",
    );
  }
  return user;
};

// Suspend or activate. The auth middleware reads the status on every request,
// so a suspended user's existing tokens stop working at once (403).
const setStatus = async (id: string, actorId: string, status: UserStatus) => {
  const user = await findChangeable(id, actorId);
  if (user.status === status) {
    throw new AppError(
      httpStatus.CONFLICT,
      `This user is already ${status.toLowerCase()}`,
    );
  }
  const [updated] = await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { status },
      select: userPublicSelect,
    }),
    prisma.auditLog.create({
      data: {
        actorId,
        action: status === "SUSPENDED" ? "USER_SUSPENDED" : "USER_ACTIVATED",
        entity: "User",
        entityId: id,
        meta: { email: user.email },
      },
    }),
  ]);
  return updated;
};

// Takes effect on the user's next request (the role is read from the DB).
const setRole = async (id: string, actorId: string, role: Role) => {
  const user = await findChangeable(id, actorId);
  if (user.role === role) {
    throw new AppError(
      httpStatus.CONFLICT,
      `This user is already ${role.toLowerCase()}`,
    );
  }
  const [updated] = await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { role },
      select: userPublicSelect,
    }),
    prisma.auditLog.create({
      data: {
        actorId,
        action: "ROLE_CHANGED",
        entity: "User",
        entityId: id,
        meta: { email: user.email, from: user.role, to: role },
      },
    }),
  ]);
  return updated;
};

export const userService = {
  getMe,
  updateMe,
  createAdmin,
  list,
  getById,
  setStatus,
  setRole,
};
