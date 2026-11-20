import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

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
