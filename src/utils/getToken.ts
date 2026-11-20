import type { Request } from "express";

// Finds a token in the three places a client may send it, in this order:
//   1. Authorization: Bearer <token>
//   2. Authorization: <token>          (no "Bearer " prefix)
//   3. a cookie named `cookieName`     (accessToken / refreshToken)
// The header wins over the cookie, so an explicit header is never overridden
// by an old cookie the browser still holds.
export const getToken = (
  req: Request,
  cookieName: "accessToken" | "refreshToken",
): string | undefined => {
  const header = req.headers.authorization?.trim();
  if (header) {
    // "Bearer" is case-insensitive in the HTTP spec, so "bearer x" works too.
    // A header of just "Bearer" (no token) becomes "" and falls through.
    const token = header.replace(/^Bearer(\s+|$)/i, "").trim();
    if (token) return token;
  }

  const cookie: unknown = req.cookies?.[cookieName];
  return typeof cookie === "string" && cookie ? cookie : undefined;
};
