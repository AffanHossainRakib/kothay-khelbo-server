import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

// No Redis-backed rate limiters in tests (set before the app is imported).
process.env.NODE_ENV = "test";

const { checkAccess } = await import("../../src/middlewares/auth");
const { issueTokens } = await import("../../src/utils/authTokens");
const { default: app } = await import("../../src/app");

const player = {
  id: "u1",
  role: "PLAYER" as const,
  status: "ACTIVE" as const,
  deletedAt: null,
};

test("T2: checkAccess decides 401 / 403 / allowed", () => {
  assert.equal(checkAccess(null, [])?.statusCode, 401);
  assert.equal(
    checkAccess({ ...player, deletedAt: new Date() }, [])?.statusCode,
    401,
  );
  assert.equal(
    checkAccess({ ...player, status: "SUSPENDED" }, [])?.statusCode,
    403,
  );
  assert.equal(checkAccess(player, ["ADMIN"])?.statusCode, 403);
  assert.equal(checkAccess(player, ["PLAYER", "ADMIN"]), null);
  assert.equal(checkAccess(player, []), null);
});

test("T3 (account): a token issued before the password change is 401", () => {
  const changedAt = new Date("2026-11-22T10:00:00.000Z");
  const user = { ...player, passwordChangedAt: changedAt };
  const second = changedAt.getTime() / 1000;
  assert.equal(
    checkAccess(user, [], { issuedAt: second - 1 })?.statusCode,
    401,
  );
  // Same second (the new token) and later are fine.
  assert.equal(checkAccess(user, [], { issuedAt: second }), null);
  assert.equal(checkAccess(user, [], { issuedAt: second + 60 }), null);
  // Never changed: any token age is fine.
  assert.equal(checkAccess(player, [], { issuedAt: 1 }), null);
});

test("T3 (account): a temporary password blocks everything except allowed routes", () => {
  const owner = { ...player, role: "OWNER" as const, mustChangePassword: true };
  const blocked = checkAccess(owner, [], { blockTempPassword: true });
  assert.equal(blocked?.statusCode, 403);
  assert.match(blocked?.message ?? "", /temporary password/);
  assert.equal(checkAccess(owner, [], { blockTempPassword: false }), null);
  // Login and refresh call it without the option: never blocked there.
  assert.equal(checkAccess(owner, []), null);
  assert.equal(
    checkAccess({ ...owner, mustChangePassword: false }, [], {
      blockTempPassword: true,
    }),
    null,
  );
});

let base = "";
let close = () => {};

before(async () => {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});

after(() => close());

// All three are rejected before any database lookup, so no DB is needed.
const getMe = async (authorization?: string) => {
  const res = await fetch(`${base}/api/v1/users/me`, {
    headers: authorization ? { authorization } : {},
  });
  return { status: res.status, body: await res.json() };
};

test("T3: GET /users/me without a token is 401 in the error shape", async () => {
  const { status, body } = await getMe();
  assert.equal(status, 401);
  assert.equal(body.success, false);
  assert.equal(body.statusCode, status);
  assert.deepEqual(body.errors, []);
});

test("T3: a garbage token is 401", async () => {
  const { status } = await getMe("Bearer garbage");
  assert.equal(status, 401);
});

test("T3: a refresh token can't be used as an access token", async () => {
  const { refreshToken } = issueTokens({ id: "u1", role: "PLAYER" });
  const { status } = await getMe(`Bearer ${refreshToken}`);
  assert.equal(status, 401);
});

test("T20: a bad token in the accessToken cookie is 401", async () => {
  const res = await fetch(`${base}/api/v1/users/me`, {
    headers: { cookie: "accessToken=garbage" },
  });
  assert.equal(res.status, 401);
});

test("T20: refresh with no token anywhere is 401", async () => {
  const res = await fetch(`${base}/api/v1/auth/refresh`, { method: "POST" });
  const body = await res.json();
  assert.equal(res.status, 401);
  assert.equal(body.message, "Refresh token is missing");
});

test("T20: an access token in the header can't be used to refresh", async () => {
  const { accessToken } = issueTokens({ id: "u1", role: "PLAYER" });
  const res = await fetch(`${base}/api/v1/auth/refresh`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}` },
  });
  assert.equal(res.status, 401);
});

test("T21: POST /auth/logout clears both cookies", async () => {
  const res = await fetch(`${base}/api/v1/auth/logout`, { method: "POST" });
  assert.equal(res.status, 200);
  const cookies = res.headers.getSetCookie().join("\n");
  assert.match(cookies, /accessToken=;.*Path=\//);
  assert.match(cookies, /refreshToken=;.*Path=\/api\/v1\/auth/);
});

// Rejected before any database lookup (no token, or a body that fails validation).
const call = async (method: string, path: string, body?: unknown) => {
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};

test("T4 (account): the new protected routes need a token", async () => {
  for (const [method, path] of [
    ["PATCH", "/auth/change-password"],
    ["POST", "/auth/set-password"],
    ["PATCH", "/users/me"],
  ] as const) {
    const { status, body } = await call(method, path, { x: 1 });
    assert.equal(status, 401, `${method} ${path}`);
    assert.equal(body.statusCode, 401);
  }
});

test("T4 (account): forgot and reset reject a bad body with field errors", async () => {
  const forgot = await call("POST", "/auth/forgot-password", { email: "nope" });
  assert.equal(forgot.status, 400);
  assert.equal(forgot.body.errors[0].path, "email");

  const reset = await call("POST", "/auth/reset-password", {
    email: "a@b.com",
    otp: "12",
    newPassword: "short",
  });
  assert.equal(reset.status, 400);
  assert.deepEqual(
    [...new Set(reset.body.errors.map((e: { path: string }) => e.path))].sort(),
    ["newPassword", "otp"],
  );
});
