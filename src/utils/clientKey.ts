import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { ipKeyGenerator } from "express-rate-limit";

// Constant-time string compare, so the secret can't be guessed byte by byte
// from response times.
export const safeEqual = (a: string | undefined, b: string | undefined) => {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

const header = (req: Request, name: string) => {
  const value = req.headers[name];
  return typeof value === "string" ? value.trim() : undefined;
};

// Who a request counts against for rate limits.
// - The browser never calls the API; the Next.js server does. With the right
//   x-internal-secret, its x-client-ip header is the real visitor.
// - With the secret but no visitor IP, it's the web server itself (rendering
//   cached public pages): null = don't limit.
// - Anything else (no or wrong secret, a forged x-client-ip) → req.ip.
export const clientKey = (req: Request, secret: string | undefined) => {
  if (safeEqual(header(req, "x-internal-secret"), secret)) {
    const visitor = header(req, "x-client-ip");
    return visitor ? ipKeyGenerator(visitor) : null;
  }
  return ipKeyGenerator(req.ip ?? "unknown");
};
