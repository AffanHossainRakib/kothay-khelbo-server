import httpStatus from "http-status";
import { AppError } from "../errors/AppError";
import { getRedis } from "../lib/redis";

const MAX_FAILURES = 5;
const WINDOW_SECONDS = 15 * 60;

const key = (email: string) => `login-fail:${email}`;

// Per-email guard against password guessing: 5 wrong passwords in 15 minutes
// locks that email's login until the window ends, even for the right password.
const assertNotLocked = async (email: string) => {
  const redis = await getRedis();
  const failures = Number(await redis.get(key(email)));
  if (failures >= MAX_FAILURES) {
    const minutes = Math.ceil((await redis.ttl(key(email))) / 60);
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      `Too many failed attempts. Try again in ${minutes} minute(s).`,
    );
  }
};

const recordFailure = async (email: string) => {
  const redis = await getRedis();
  const failures = await redis.incr(key(email));
  // The window starts at the first failure; later failures don't extend it.
  if (failures === 1) await redis.expire(key(email), WINDOW_SECONDS);
};

const clearFailures = async (email: string) => {
  const redis = await getRedis();
  await redis.del(key(email));
};

export const loginLockout = { assertNotLocked, recordFailure, clearFailures };
