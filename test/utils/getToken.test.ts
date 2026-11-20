import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request } from "express";
import { getToken } from "../../src/utils/getToken";

// Just the two parts of a request getToken reads.
const req = (authorization?: string, cookies: Record<string, string> = {}) =>
  ({ headers: { authorization }, cookies }) as unknown as Request;

test("T20: reads 'Bearer <token>' from the Authorization header", () => {
  assert.equal(getToken(req("Bearer abc"), "accessToken"), "abc");
  assert.equal(getToken(req("bearer abc"), "accessToken"), "abc");
});

test("T20: reads a bare token without the Bearer prefix", () => {
  assert.equal(getToken(req("abc"), "accessToken"), "abc");
});

test("T20: falls back to the matching cookie", () => {
  assert.equal(
    getToken(req(undefined, { accessToken: "fromCookie" }), "accessToken"),
    "fromCookie",
  );
  assert.equal(
    getToken(req(undefined, { refreshToken: "r1" }), "refreshToken"),
    "r1",
  );
  // The access cookie is never used as a refresh token, or the other way round.
  assert.equal(
    getToken(req(undefined, { accessToken: "a1" }), "refreshToken"),
    undefined,
  );
});

test("T20: the header wins over the cookie", () => {
  assert.equal(
    getToken(
      req("Bearer fromHeader", { accessToken: "fromCookie" }),
      "accessToken",
    ),
    "fromHeader",
  );
});

test("T20: nothing, or 'Bearer' with no token, gives undefined", () => {
  assert.equal(getToken(req(), "accessToken"), undefined);
  assert.equal(getToken(req("Bearer   "), "accessToken"), undefined);
});
