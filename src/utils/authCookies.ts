import type { CookieOptions, Response } from "express";
import jwt from "jsonwebtoken";
import config from "../config";

// httpOnly: page JavaScript can't read the token, so an XSS bug can't steal it.
// secure: HTTPS only in production (localhost is plain HTTP in dev).
// sameSite "lax": the web app and API are the same *site* (both under
// itsaffan.com; both localhost in dev), so the browser still sends the cookie
// to the API, while other websites can't make it send the cookie on a POST.
const base = (): CookieOptions => ({
  httpOnly: true,
  secure: config.node_env === "production",
  sameSite: "lax",
});

// The refresh cookie is only sent to /auth routes, not on every API call.
const REFRESH_PATH = "/api/v1/auth";

// The cookie expires exactly when the token does (read from its `exp` claim),
// so there is no second duration to keep in sync with JWT_*_EXPIRES_IN.
const expiresAt = (token: string) => {
  const decoded = jwt.decode(token);
  return typeof decoded === "object" && decoded?.exp
    ? new Date(decoded.exp * 1000)
    : undefined;
};

export const setAuthCookies = (
  res: Response,
  tokens: { accessToken: string; refreshToken?: string },
) => {
  res.cookie("accessToken", tokens.accessToken, {
    ...base(),
    path: "/",
    expires: expiresAt(tokens.accessToken),
  });
  if (tokens.refreshToken) {
    res.cookie("refreshToken", tokens.refreshToken, {
      ...base(),
      path: REFRESH_PATH,
      expires: expiresAt(tokens.refreshToken),
    });
  }
};

// Must use the same path/flags as when set, or the browser keeps the cookie.
export const clearAuthCookies = (res: Response) => {
  res.clearCookie("accessToken", { ...base(), path: "/" });
  res.clearCookie("refreshToken", { ...base(), path: REFRESH_PATH });
};
