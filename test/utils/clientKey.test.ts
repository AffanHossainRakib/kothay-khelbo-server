import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request } from "express";
import { clientKey, safeEqual } from "../../src/utils/clientKey";

const SECRET = "s3cret-value";
const req = (headers: Record<string, string>, ip = "203.0.113.9") =>
  ({ headers, ip }) as unknown as Request;

test("T1 (hardening): with the right secret, the forwarded visitor IP is the key", () => {
  assert.equal(
    clientKey(
      req({ "x-internal-secret": SECRET, "x-client-ip": "198.51.100.7" }),
      SECRET,
    ),
    "198.51.100.7",
  );
});

test("T1 (hardening): a forged x-client-ip without the secret is keyed by req.ip", () => {
  assert.equal(
    clientKey(req({ "x-client-ip": "198.51.100.7" }), SECRET),
    "203.0.113.9",
  );
  assert.equal(
    clientKey(
      req({ "x-internal-secret": "wrong", "x-client-ip": "198.51.100.7" }),
      SECRET,
    ),
    "203.0.113.9",
  );
});

test("T1 (hardening): the web server itself (secret, no visitor IP) isn't limited", () => {
  assert.equal(clientKey(req({ "x-internal-secret": SECRET }), SECRET), null);
});

test("T1 (hardening): no secret configured means nothing is trusted", () => {
  assert.equal(
    clientKey(
      req({ "x-internal-secret": "", "x-client-ip": "198.51.100.7" }),
      undefined,
    ),
    "203.0.113.9",
  );
});

test("T1 (hardening): IPv6 visitors are grouped by /56 so they can't rotate addresses", () => {
  const a = clientKey(
    req({ "x-internal-secret": SECRET, "x-client-ip": "2001:db8:abcd:12::1" }),
    SECRET,
  );
  const b = clientKey(
    req({
      "x-internal-secret": SECRET,
      "x-client-ip": "2001:db8:abcd:12::ffff",
    }),
    SECRET,
  );
  assert.equal(a, b);
});

test("T1 (hardening): safeEqual", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false);
  assert.equal(safeEqual(undefined, "abc"), false);
});
