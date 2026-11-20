import httpStatus from "http-status";
import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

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

const getMe = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: userPublicSelect,
  });
  if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");
  return user;
};

export const userService = { getMe };
