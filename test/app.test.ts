import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

// Set before app is imported: config reads env once, and dotenv never overrides it.
const CLIENT_URL = "http://localhost:3000";
process.env.CLIENT_URL = CLIENT_URL;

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
