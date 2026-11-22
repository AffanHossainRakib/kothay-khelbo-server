import httpStatus from "http-status";
import config from "../../config";
import { isDemoEmail } from "../../constants/demoAccounts";
import { sendWelcomeEmail } from "../../emails";
import { AppError } from "../../errors/AppError";
import { Prisma } from "../../generated/prisma/client";
import { verifyGoogleIdToken } from "../../lib/googleAuth";
import { prisma } from "../../lib/prisma";
import { getRedis } from "../../lib/redis";
import { checkAccess } from "../../middlewares/auth";
import { issueAccessToken, issueTokens } from "../../utils/authTokens";
import { jwtUtils } from "../../utils/jwt";
import { loginLockout } from "../../utils/loginLockout";
import { issueOtp, verifyOtp } from "../../utils/otp";
import { comparePassword, hashPassword } from "../../utils/password";
import { userPublicSelect } from "../user/user.service";
import type {
  TChangePasswordPayload,
  TLoginPayload,
  TPendingRegistration,
  TRegisterPayload,
  TResetPasswordPayload,
  TVerifyEmailPayload,
} from "./auth.interface";

const PENDING_TTL_SECONDS = 10 * 60;
const pendingKey = (email: string) => `pending-register:${email}`;

const emailTaken = () =>
  new AppError(
    httpStatus.CONFLICT,
    "An account with this email already exists. Log in instead.",
  );

// Sent once, when a new account is created. The account already exists by then,
// so a mail failure is only logged: failing the request would make the player
// retry and hit "email already exists".
const sendWelcome = async (email: string, name: string) => {
  try {
    await sendWelcomeEmail(email, name);
  } catch (error) {
    console.error(`Welcome email to ${email} failed:`, error);
  }
};

// The @unique on email is the last line of defence when two requests race.
const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

// Step 1: nothing goes into the database yet. The details wait in Redis for
// 10 minutes and a code is emailed. Registering again resends the code.
const register = async (payload: TRegisterPayload) => {
  const existing = await prisma.user.findUnique({
    where: { email: payload.email },
    select: { id: true },
  });
  if (existing) throw emailTaken();

  const pending: TPendingRegistration = {
    name: payload.name,
    phone: payload.phone,
    passwordHash: await hashPassword(payload.password),
  };

  // issueOtp enforces the 60-second resend cooldown before anything is saved or sent.
  await issueOtp("register", payload.email);

  const redis = await getRedis();
  await redis.set(pendingKey(payload.email), JSON.stringify(pending), {
    EX: PENDING_TTL_SECONDS,
  });
};

// Step 2: the code proves the person owns the email, so the account is created now.
const verifyEmail = async ({ email, otp }: TVerifyEmailPayload) => {
  await verifyOtp("register", email, otp);

  const redis = await getRedis();
  const saved = await redis.get(pendingKey(email));
  if (!saved) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Registration expired. Please register again.",
    );
  }
  const pending: TPendingRegistration = JSON.parse(saved);

  try {
    // Nested create: user and profile are written together or not at all.
    const user = await prisma.user.create({
      data: {
        email,
        password: pending.passwordHash,
        signupMethod: "EMAIL",
        role: "PLAYER",
        profile: { create: { name: pending.name, phone: pending.phone } },
      },
      select: userPublicSelect,
    });
    await redis.del(pendingKey(email));
    await sendWelcome(email, pending.name);
    return { ...issueTokens(user), user };
  } catch (error) {
    // Someone created this email (e.g. via Google) while the code was pending.
    if (isUniqueViolation(error)) throw emailTaken();
    throw error;
  }
};

const invalidCredentials = () =>
  new AppError(httpStatus.UNAUTHORIZED, "Invalid email or password");

const login = async ({ email, password }: TLoginPayload) => {
  await loginLockout.assertNotLocked(email);

  const found = await prisma.user.findUnique({
    where: { email },
    select: { ...userPublicSelect, password: true, deletedAt: true },
  });

  // Unknown email and wrong password give the same answer, so the login form
  // can't be used to find out which emails have accounts.
  if (!found || found.deletedAt) {
    await loginLockout.recordFailure(email);
    throw invalidCredentials();
  }

  if (!found.password) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "This account was created with Google. Log in with Google, then set a password from your profile to use password login as well.",
    );
  }

  if (!(await comparePassword(password, found.password))) {
    await loginLockout.recordFailure(email);
    throw invalidCredentials();
  }

  // Only after the password is right, so a suspension isn't revealed to strangers.
  const denied = checkAccess(found, []);
  if (denied) throw denied;

  await loginLockout.clearFailures(email);

  const { password: _hash, deletedAt: _deletedAt, ...user } = found;
  return { ...issueTokens(user), user };
};

const refresh = async (refreshToken: string | undefined) => {
  if (!refreshToken) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Refresh token is missing");
  }
  const verified = jwtUtils.verifyToken(
    refreshToken,
    config.jwt_refresh_secret,
  );
  if (!verified.success || verified.data.type !== "refresh") {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      "Invalid or expired refresh token. Please log in again.",
    );
  }

  // Re-check the account, so a suspended or deleted user can't keep refreshing,
  // and a refresh token from before a password change stops working.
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
  const denied = checkAccess(user, [], { issuedAt: verified.data.iat });
  if (denied) throw denied;

  return { accessToken: issueAccessToken(user!) };
};

// Google login is for players only. Owners and admins get their accounts from
// an admin and must use their password.
const googleLogin = async (idToken: string) => {
  const google = await verifyGoogleIdToken(idToken);

  const found = await prisma.user.findFirst({
    where: { OR: [{ googleId: google.googleId }, { email: google.email }] },
    select: {
      ...userPublicSelect,
      googleId: true,
      deletedAt: true,
    },
  });

  if (found) {
    if (found.role !== "PLAYER") {
      throw new AppError(
        httpStatus.FORBIDDEN,
        "Google sign-in is for players only. Please log in with your email and password.",
      );
    }
    const denied = checkAccess(found, []);
    if (denied) throw denied;

    // Same email, same account: only link the Google id, the first time.
    // Password, name, phone and photo stay exactly as they were.
    if (!found.googleId) {
      await prisma.user.update({
        where: { id: found.id },
        data: { googleId: google.googleId },
      });
    }

    const { googleId: _googleId, deletedAt: _deletedAt, ...user } = found;
    return { ...issueTokens(user), user };
  }

  try {
    const user = await prisma.user.create({
      data: {
        email: google.email,
        googleId: google.googleId,
        signupMethod: "GOOGLE",
        role: "PLAYER",
        profile: { create: { name: google.name, photoUrl: google.picture } },
      },
      select: userPublicSelect,
    });
    // Only for a brand-new account; linking Google to an existing one sends nothing.
    await sendWelcome(google.email, google.name);
    return { ...issueTokens(user), user };
  } catch (error) {
    if (isUniqueViolation(error)) throw emailTaken();
    throw error;
  }
};

const demoLocked = () =>
  new AppError(
    httpStatus.FORBIDDEN,
    "Demo accounts are shared, so their password can't be changed.",
  );

// Rounded down to the second, because a JWT's `iat` is in whole seconds.
// Tokens issued before this moment are rejected (middlewares/auth.ts).
const passwordChangedNow = () => new Date(Math.floor(Date.now() / 1000) * 1000);

const findWithPassword = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, password: true },
  });
  if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");
  return user;
};

// Also the way out of a temporary password: clears mustChangePassword. Every
// older token dies, so the caller gets a fresh pair (and fresh cookies).
const changePassword = async (
  userId: string,
  { currentPassword, newPassword }: TChangePasswordPayload,
) => {
  const found = await findWithPassword(userId);
  if (isDemoEmail(found.email)) throw demoLocked();
  if (!found.password) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "This account has no password yet. Set one from your profile instead.",
    );
  }
  if (!(await comparePassword(currentPassword, found.password))) {
    throw new AppError(httpStatus.BAD_REQUEST, "Current password is incorrect");
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      password: await hashPassword(newPassword),
      mustChangePassword: false,
      passwordChangedAt: passwordChangedNow(),
    },
    select: userPublicSelect,
  });
  return { ...issueTokens(user), user };
};

// For a player who signed up with Google and has no password yet. Nothing to
// invalidate (there was no password), so the current tokens stay valid.
const setPassword = async (userId: string, newPassword: string) => {
  const found = await findWithPassword(userId);
  if (isDemoEmail(found.email)) throw demoLocked();
  if (found.password) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "This account already has a password. Use change password instead.",
    );
  }
  await prisma.user.update({
    where: { id: userId },
    data: { password: await hashPassword(newPassword) },
  });
};

// Always the same reply, so this can't be used to find out which emails have
// accounts. That includes the 60-second cooldown (the page has its own timer)
// and a mail failure: both are only logged.
const forgotPassword = async (email: string) => {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { status: true, deletedAt: true },
  });
  if (!user || user.deletedAt || user.status !== "ACTIVE" || isDemoEmail(email))
    return;

  try {
    await issueOtp("reset", email);
  } catch (error) {
    if (!(error instanceof AppError && error.statusCode === 429)) {
      console.error(`Reset code for ${email} failed:`, error);
    }
  }
};

// The code proves the person owns the email, so this also clears a temporary
// password and gives a Google-only player a password. Every old token dies.
const resetPassword = async ({
  email,
  otp,
  newPassword,
}: TResetPasswordPayload) => {
  if (isDemoEmail(email)) throw demoLocked();
  await verifyOtp("reset", email, otp);

  const updated = await prisma.user.updateMany({
    where: { email, deletedAt: null },
    data: {
      password: await hashPassword(newPassword),
      mustChangePassword: false,
      passwordChangedAt: passwordChangedNow(),
    },
  });
  if (updated.count === 0) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid or expired OTP");
  }
  await loginLockout.clearFailures(email);
};

export const authService = {
  register,
  verifyEmail,
  login,
  refresh,
  googleLogin,
  changePassword,
  setPassword,
  forgotPassword,
  resetPassword,
};
