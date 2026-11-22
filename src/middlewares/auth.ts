import type { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import config from "../config";
import { AppError } from "../errors/AppError";
import type { Role, UserStatus } from "../generated/prisma/enums";
import { prisma } from "../lib/prisma";
import { catchAsync } from "../utils/catchAsync";
import { getToken } from "../utils/getToken";
import { jwtUtils } from "../utils/jwt";

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role };
    }
  }
}

type TAccessUser = {
  id: string;
  role: Role;
  status: UserStatus;
  deletedAt: Date | null;
  mustChangePassword?: boolean;
  passwordChangedAt?: Date | null;
} | null;

type TAccessOptions = {
  issuedAt?: number; // The token's `iat` (seconds). Tokens issued before the last password change are dead.
  blockTempPassword?: boolean; // True for every protected endpoint except the few a temporary-password user may use.
};

// Pure decision, so it can be unit tested without a database.
// 401 = we don't know who you are; 403 = we know, but you may not do this.
export const checkAccess = (
  user: TAccessUser,
  roles: Role[],
  { issuedAt, blockTempPassword = false }: TAccessOptions = {},
) => {
  if (!user || user.deletedAt) {
    return new AppError(
      httpStatus.UNAUTHORIZED,
      "Your session is no longer valid. Please log in again.",
    );
  }
  // passwordChangedAt is stored rounded down to the second, like `iat`.
  if (
    issuedAt !== undefined &&
    user.passwordChangedAt &&
    issuedAt * 1000 < user.passwordChangedAt.getTime()
  ) {
    return new AppError(
      httpStatus.UNAUTHORIZED,
      "Your password was changed. Please log in again.",
    );
  }
  if (user.status === "SUSPENDED") {
    return new AppError(
      httpStatus.FORBIDDEN,
      "Your account is suspended. Please contact support.",
    );
  }
  if (blockTempPassword && user.mustChangePassword) {
    return new AppError(
      httpStatus.FORBIDDEN,
      "You are using a temporary password. Change it before doing anything else.",
    );
  }
  if (roles.length && !roles.includes(user.role)) {
    return new AppError(
      httpStatus.FORBIDDEN,
      "You do not have permission to access this resource",
    );
  }
  return null;
};

const makeAuth = (roles: Role[], blockTempPassword: boolean) =>
  catchAsync(async (req: Request, _res: Response, next: NextFunction) => {
    const token = getToken(req, "accessToken");
    if (!token) {
      throw new AppError(httpStatus.UNAUTHORIZED, "You are not logged in");
    }

    const verified = jwtUtils.verifyToken(token, config.jwt_access_secret);
    if (!verified.success || verified.data.type !== "access") {
      throw new AppError(
        httpStatus.UNAUTHORIZED,
        "Invalid or expired token. Please log in again.",
      );
    }

    // Read the user fresh, so a suspension, deletion or password change takes
    // effect at once instead of when the token expires.
    const user = await prisma.user.findUnique({
      where: { id: verified.data.userId },
      select: {
        id: true,
        role: true,
        status: true,
        deletedAt: true,
        mustChangePassword: true,
        passwordChangedAt: true,
      },
    });

    const error = checkAccess(user, roles, {
      issuedAt: verified.data.iat,
      blockTempPassword,
    });
    if (error) throw error;

    req.user = { id: user!.id, role: user!.role };
    next();
  });

// auth() = any logged-in user; auth("ADMIN") = admins only.
// Both refuse a user who still has to replace a temporary password.
export const auth = (...roles: Role[]) => makeAuth(roles, true);

// Only for the endpoints a temporary-password user needs to get out of that
// state: GET /users/me and PATCH /auth/change-password.
export const authAllowTempPassword = (...roles: Role[]) =>
  makeAuth(roles, false);
