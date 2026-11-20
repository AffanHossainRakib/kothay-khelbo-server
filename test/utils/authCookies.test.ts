import assert from "node:assert/strict";
import { test } from "node:test";
import type { CookieOptions, Response } from "express";
import { clearAuthCookies, setAuthCookies } from "../../src/utils/authCookies";
import { issueTokens } from "../../src/utils/authTokens";

type TCall = { name: string; value?: string; options: CookieOptions };

// A stand-in for Express's res that records cookie calls.
const fakeRes = () => {
  const set: TCall[] = [];
  const cleared: TCall[] = [];
  const res = {
    cookie(name: string, value: string, options: CookieOptions) {
      set.push({ name, value, options });
      return this;
    },
    clearCookie(name: string, options: CookieOptions) {
      cleared.push({ name, options });
      return this;
    },
  } as unknown as Response;
  return { res, set, cleared };
};

test("T21: login cookies are httpOnly, lax, and expire with the token", () => {
  const tokens = issueTokens({ id: "u1", role: "PLAYER" });
  const { res, set } = fakeRes();
  setAuthCookies(res, tokens);

  const access = set.find((c) => c.name === "accessToken");
  const refresh = set.find((c) => c.name === "refreshToken");
  assert.equal(access?.value, tokens.accessToken);
  assert.equal(refresh?.value, tokens.refreshToken);

  for (const c of [access, refresh]) {
    assert.equal(c?.options.httpOnly, true);
    assert.equal(c?.options.sameSite, "lax");
    assert.ok(c?.options.expires instanceof Date);
  }
  assert.equal(access?.options.path, "/");
  assert.equal(refresh?.options.path, "/api/v1/auth");
  // The refresh cookie lives much longer than the access cookie.
  assert.ok(
    (refresh?.options.expires as Date) > (access?.options.expires as Date),
  );
});

test("T21: refresh sets only the access cookie", () => {
  const { accessToken } = issueTokens({ id: "u1", role: "PLAYER" });
  const { res, set } = fakeRes();
  setAuthCookies(res, { accessToken });
  assert.deepEqual(
    set.map((c) => c.name),
    ["accessToken"],
  );
});

test("T21: logout clears both cookies on the same paths they were set", () => {
  const { res, cleared } = fakeRes();
  clearAuthCookies(res);
  assert.deepEqual(
    cleared.map((c) => [c.name, c.options.path]),
    [
      ["accessToken", "/"],
      ["refreshToken", "/api/v1/auth"],
    ],
  );
});
