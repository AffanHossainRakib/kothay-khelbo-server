import type { NextFunction, Request, Response } from "express";
import { type Options, rateLimit } from "express-rate-limit";
import httpStatus from "http-status";
import { RedisStore } from "rate-limit-redis";
import config from "../config";
import { getRedis } from "../lib/redis";
import { clientKey } from "../utils/clientKey";

const MINUTE = 60_000;

type TLimiter = {
  name: string;
  windowMs: number;
  limit: number | ((req: Request) => number);
  // "visitor": by IP (see clientKey). "user": by account (after auth()).
  by: "visitor" | "user";
  // Count only requests that end in an error (400 and up).
  failuresOnly?: boolean;
};

const keyFor = (req: Request, by: TLimiter["by"]) =>
  by === "user" && req.user
    ? `user:${req.user.id}`
    : clientKey(req, config.internal_api_secret);

// One limiter = one Redis counter per key, shared by every Vercel instance.
// The 429 uses the shared error shape; RateLimit headers tell the client when
// it can try again.
const makeLimiter = ({
  name,
  windowMs,
  limit,
  by,
  failuresOnly = false,
}: TLimiter) => {
  if (!config.rate_limit_enabled) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  const minutes = Math.round(windowMs / MINUTE);
  const options: Partial<Options> = {
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests: failuresOnly,
    // Redis down: let requests through rather than take the whole API down.
    passOnStoreError: true,
    store: new RedisStore({
      prefix: `rl:${name}:`,
      sendCommand: async (...args: string[]) =>
        (await getRedis()).sendCommand(args),
    }),
    // The web server rendering cached public pages has no visitor: not limited.
    skip: (req) => keyFor(req, by) === null,
    keyGenerator: (req) => keyFor(req, by) as string,
    handler: (_req, res) => {
      res.status(httpStatus.TOO_MANY_REQUESTS).json({
        success: false,
        statusCode: httpStatus.TOO_MANY_REQUESTS,
        message: `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
        errors: [],
      });
    },
  };
  return rateLimit(options);
};

export const limiters = {
  // Every /api/v1 request. Logged-in pages make several calls each, so a
  // request with a token gets a higher allowance.
  global: makeLimiter({
    name: "global",
    windowMs: 15 * MINUTE,
    limit: (req) => (req.headers.authorization ? 300 : 100),
    by: "visitor",
  }),
  // Login and Google: 5 FAILED tries. A successful login doesn't count, so
  // switching between the demo accounts never locks a visitor out.
  login: makeLimiter({
    name: "login",
    windowMs: 15 * MINUTE,
    limit: 5,
    by: "visitor",
    failuresOnly: true,
  }),
  // Register, verify, forgot/reset password, owner OTP.
  auth: makeLimiter({
    name: "auth",
    windowMs: 15 * MINUTE,
    limit: 5,
    by: "visitor",
  }),
  // Every logged-in tab refreshes about every 15 minutes: much higher than login.
  refresh: makeLimiter({
    name: "refresh",
    windowMs: 15 * MINUTE,
    limit: 60,
    by: "visitor",
  }),
  booking: makeLimiter({
    name: "booking",
    windowMs: MINUTE,
    limit: 10,
    by: "user",
  }),
  payment: makeLimiter({
    name: "payment",
    windowMs: MINUTE,
    limit: 5,
    by: "user",
  }),
  search: makeLimiter({
    name: "search",
    windowMs: MINUTE,
    limit: 60,
    by: "visitor",
  }),
  // Sends an email each time.
  contact: makeLimiter({
    name: "contact",
    windowMs: 60 * MINUTE,
    limit: 5,
    by: "visitor",
  }),
};
