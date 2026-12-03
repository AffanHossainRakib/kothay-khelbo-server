import assert from "node:assert/strict";
import { test } from "node:test";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import config from "../../src/config";
import { AppError } from "../../src/errors/AppError";
import { Prisma } from "../../src/generated/prisma/client";
import { globalErrorHandler } from "../../src/middlewares/globalErrorHandler";

// Minimal stand-in for Express's res: records the status and JSON body.
const run = (err: unknown) => {
  const out: { status?: number; body?: Record<string, unknown> } = {};
  const res = {
    status(code: number) {
      out.status = code;
      return this;
    },
    json(body: Record<string, unknown>) {
      out.body = body;
    },
  } as unknown as Response;
  globalErrorHandler(err, {} as Request, res, (() => {}) as NextFunction);
  return out;
};

test("T4: ZodError becomes 400 with one { path, message } per issue", () => {
  const schema = z.object({
    email: z.email(),
    address: z.object({ city: z.string() }),
  });
  const result = schema.safeParse({ email: "nope", address: {} });
  assert.equal(result.success, false);

  const { status, body } = run(result.error);
  assert.equal(status, 400);
  assert.equal(body?.success, false);
  assert.equal(body?.statusCode, status);
  assert.equal(body?.message, "Validation failed");
  const errors = body?.errors as { path: string; message: string }[];
  assert.deepEqual(
    errors.map((e) => e.path),
    ["email", "address.city"],
  );
  assert.ok(errors.every((e) => typeof e.message === "string" && e.message));
});

test("T5: AppError keeps its status and message", () => {
  const { status, body } = run(new AppError(403, "Forbidden"));
  assert.equal(status, 403);
  assert.equal(body?.message, "Forbidden");
  assert.deepEqual(body?.errors, []);
});

test("T6: unknown error hides details in production only", (t) => {
  t.mock.method(console, "error", () => {}); // 500s are logged; keep test output clean
  const original = config.node_env;
  try {
    config.node_env = "production";
    const prod = run(new Error("db exploded"));
    assert.equal(prod.status, 500);
    assert.equal(prod.body?.message, "Internal server error");
    assert.equal("stack" in (prod.body ?? {}), false);
    assert.deepEqual(prod.body?.errors, []);

    config.node_env = "development";
    const dev = run(new Error("db exploded"));
    assert.equal(dev.status, 500);
    assert.equal(dev.body?.message, "db exploded");
    assert.equal(typeof dev.body?.stack, "string");
  } finally {
    config.node_env = original;
  }
});

test("T5 (account): a too-large upload becomes a readable 400", async () => {
  const { MulterError } = await import("multer");
  const { status, body } = run(new MulterError("LIMIT_FILE_SIZE", "photo"));
  assert.equal(status, 400);
  assert.equal(body?.statusCode, 400);
  assert.equal(body?.message, "Photo must be 1 MB or smaller");
  assert.deepEqual(body?.errors, [
    { path: "photo", message: "Photo must be 1 MB or smaller" },
  ]);
});

test("Database errors caused by the request are 4xx, not 500", () => {
  const db = (code: string) =>
    run(
      new Prisma.PrismaClientKnownRequestError("raw SQL details", {
        code,
        clientVersion: "7",
      }),
    );
  assert.equal(db("P2002").status, 409); // already exists
  assert.equal(db("P2003").status, 400); // points at a row that isn't there
  assert.equal(db("P2025").status, 409); // changed by someone else meanwhile
  assert.equal(db("P1001").status, 500); // database down is still our fault
  assert.doesNotMatch(String(db("P2003").body?.message), /SQL/);
});

test("A cut-off upload is 400", () => {
  assert.equal(run(new Error("Unexpected end of form")).status, 400);
  assert.equal(run(new Error("Multipart: Boundary not found")).status, 400);
});
