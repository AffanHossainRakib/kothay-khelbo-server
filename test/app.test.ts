import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

// Set before app is imported: config reads env once, and dotenv never overrides it.
const CLIENT_URL = "http://localhost:3000";
process.env.CLIENT_URL = CLIENT_URL;
// No Redis-backed rate limiters in tests (they would also share counters with dev).
process.env.NODE_ENV = "test";
process.env.CRON_SECRET = "test-cron-secret";

const { default: app } = await import("../src/app");

let base = "";
let close = () => {};

before(async () => {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});

after(() => close());

test("T7: malformed JSON is a 400 in the error shape, not a 500", async () => {
  const res = await fetch(`${base}/api/v1/health`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{bad json",
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.statusCode, res.status);
  assert.equal(typeof body.message, "string");
  assert.deepEqual(body.errors, []);
});

test("T8: GET /api/v1/health returns the success shape", async () => {
  const res = await fetch(`${base}/api/v1/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.statusCode, res.status);
  assert.equal(typeof body.message, "string");
  assert.equal(body.data.status, "ok");
  assert.equal(typeof body.data.environment, "string");
  assert.equal(typeof body.data.uptime, "number");
  assert.ok(!Number.isNaN(Date.parse(body.data.timestamp)));
});

test("T9: unknown route returns 404 in the error shape", async () => {
  const res = await fetch(`${base}/api/v1/does-not-exist`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.statusCode, res.status);
  assert.equal(typeof body.message, "string");
  assert.deepEqual(body.errors, []);
});

test("T10: helmet headers are set", async () => {
  const res = await fetch(`${base}/api/v1/health`);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-powered-by"), null);
});

test("T11: CORS allows CLIENT_URL with credentials, nothing else", async () => {
  const allowed = await fetch(`${base}/api/v1/health`, {
    headers: { origin: CLIENT_URL },
  });
  assert.equal(allowed.headers.get("access-control-allow-origin"), CLIENT_URL);
  assert.equal(allowed.headers.get("access-control-allow-credentials"), "true");

  const other = await fetch(`${base}/api/v1/health`, {
    headers: { origin: "https://evil.example" },
  });
  assert.notEqual(
    other.headers.get("access-control-allow-origin"),
    "https://evil.example",
  );
});

test("T2 (contact): an invalid contact form is a 400 listing the bad fields", async () => {
  const res = await fetch(`${base}/api/v1/contact`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "R",
      email: "nope",
      topic: "BOOKING",
      message: "hi",
    }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.statusCode, 400);
  const paths = body.errors.map((e: { path: string }) => e.path).sort();
  assert.deepEqual(paths, ["email", "message", "name"]);
});

test("T5 (venues): owner-only routes need a token, bad search input is a 400", async () => {
  const noToken = await fetch(`${base}/api/v1/venues`, { method: "POST" });
  assert.equal(noToken.status, 401);
  assert.equal((await noToken.json()).statusCode, 401);

  const badSort = await fetch(`${base}/api/v1/venues?sortBy=cheapest`);
  assert.equal(badSort.status, 400);
  const body = await badSort.json();
  assert.equal(body.success, false);
  assert.deepEqual(
    body.errors.map((e: { path: string }) => e.path),
    ["sortBy"],
  );

  const badId = await fetch(`${base}/api/v1/venues/not-a-uuid`);
  assert.equal(badId.status, 400);
});

test("T5 (owner): an application needs a verified-email token; admin routes need a login", async () => {
  const valid = {
    owner: {
      name: "Karim Uddin",
      phone: "01811223344",
      tradeLicenseNumber: "TRAD-12345",
    },
    venue: {
      name: "Aftabnagar Arena",
      areaId: "04f11da3-d708-4567-a30c-955ce3a40906",
      address: "Block C, Road 4",
      openHour: 6,
      closeHour: 26,
      fields: [
        {
          name: "Field A",
          sportId: "8869b7a0-eb09-4a52-9441-11fd4d49841e",
          basePrice: 1800,
          peakPrice: 2400,
        },
      ],
    },
  };
  const form = new FormData();
  form.append("data", JSON.stringify(valid));
  form.append("applicationToken", "not-a-real-token");
  const res = await fetch(`${base}/api/v1/owner-applications`, {
    method: "POST",
    body: form,
  });
  assert.equal(res.status, 400);
  assert.match((await res.json()).message, /Verify your email again/);

  const admins = await fetch(`${base}/api/v1/users/admins`, { method: "POST" });
  assert.equal(admins.status, 401);

  const list = await fetch(`${base}/api/v1/owner-applications`);
  assert.equal(list.status, 401);
});

test("T5 (booking): booking needs a player login; slots need a valid date", async () => {
  const res = await fetch(`${base}/api/v1/bookings`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 401);

  const slots = await fetch(
    `${base}/api/v1/fields/f0000000-0000-4000-8000-000000000101/slots?date=tomorrow`,
  );
  assert.equal(slots.status, 400);
});

test("T2 (hardening): the sweep needs the cron secret", async () => {
  const none = await fetch(`${base}/api/v1/jobs/sweep`);
  assert.equal(none.status, 401);
  assert.equal((await none.json()).success, false);
  const wrong = await fetch(`${base}/api/v1/jobs/sweep`, {
    headers: { authorization: "Bearer nope" },
  });
  assert.equal(wrong.status, 401);
});

test("T6 (hardening): the temporary /hits counter is gone", async () => {
  const res = await fetch(`${base}/api/v1/hits`);
  assert.equal(res.status, 404);
});

test("T3 (hardening): the public user shape never includes the password hash", async () => {
  const { userPublicSelect } = await import("../src/modules/user/user.service");
  assert.equal("password" in userPublicSelect, false);
});
