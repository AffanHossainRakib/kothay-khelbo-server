import { randomInt } from "node:crypto";
import httpStatus from "http-status";
import config from "../config";
import { sendOtpEmail } from "../emails";
import { AppError } from "../errors/AppError";
import { getRedis } from "../lib/redis";

// "register" now; "reset" and "owner-application" come with later features.
export type OtpPurpose = "register";

const OTP_TTL_SECONDS = 10 * 60;
const COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;

const otpKey = (purpose: OtpPurpose, email: string) =>
  `otp:${purpose}:${email}`;
const cooldownKey = (purpose: OtpPurpose, email: string) =>
  `otp-cooldown:${purpose}:${email}`;

// Creates a new 6-digit code (replacing any older one) and emails it.
// One email per minute per address and purpose, so nobody can spam an inbox.
export const issueOtp = async (purpose: OtpPurpose, email: string) => {
  const redis = await getRedis();

  // SET NX only succeeds if the key does not exist yet, so it doubles as the "too soon" check.
  const allowed = await redis.set(cooldownKey(purpose, email), "1", {
    NX: true,
    EX: COOLDOWN_SECONDS,
  });
  if (!allowed) {
    const wait = await redis.ttl(cooldownKey(purpose, email));
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      `Please wait ${wait} seconds before requesting a new code`,
    );
  }

  const code = randomInt(100000, 1000000).toString();
  const key = otpKey(purpose, email);
  // MULTI runs the three commands as one unit: the old code is gone the moment the new one exists.
  await redis
    .multi()
    .del(key)
    .hSet(key, { code, attempts: 0 })
    .expire(key, OTP_TTL_SECONDS)
    .exec();

  if (config.node_env === "development") {
    console.log(`[DEV] OTP for ${email} (${purpose}): ${code}`);
  }

  await sendOtpEmail(email, code, OTP_TTL_SECONDS / 60);
};

// Throws unless the code matches. After 5 wrong tries the code is deleted,
// so guessing has at most a 5 in 1,000,000 chance. A used code is deleted too.
export const verifyOtp = async (
  purpose: OtpPurpose,
  email: string,
  code: string,
) => {
  const redis = await getRedis();
  const key = otpKey(purpose, email);
  const invalid = new AppError(
    httpStatus.BAD_REQUEST,
    "Invalid or expired OTP",
  );

  const saved = await redis.hGet(key, "code");
  if (!saved) throw invalid;

  if (saved !== code) {
    const attempts = await redis.hIncrBy(key, "attempts", 1);
    if (attempts >= MAX_ATTEMPTS) await redis.del(key);
    throw invalid;
  }

  await redis.del(key);
};
