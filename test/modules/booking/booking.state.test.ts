import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError } from "../../../src/errors/AppError";
import {
  assertTransition,
  canTransition,
} from "../../../src/modules/booking/booking.state";

test("T3 (booking): allowed moves", () => {
  assert.ok(canTransition("PENDING_PAYMENT", "CONFIRMED"));
  assert.ok(canTransition("PENDING_PAYMENT", "EXPIRED"));
  assert.ok(canTransition("PENDING_PAYMENT", "CANCELLED"));
  assert.ok(canTransition("CONFIRMED", "COMPLETED"));
  assert.ok(canTransition("CONFIRMED", "NO_SHOW"));
  assert.ok(canTransition("CONFIRMED", "CANCELLED"));
  // Late payment while the hours are still free (feature 6).
  assert.ok(canTransition("EXPIRED", "CONFIRMED"));
});

test("T3 (booking): everything else is refused with 409", () => {
  for (const [from, to] of [
    ["PENDING_PAYMENT", "COMPLETED"],
    ["PENDING_PAYMENT", "NO_SHOW"],
    ["CONFIRMED", "PENDING_PAYMENT"],
    ["COMPLETED", "CANCELLED"],
    ["EXPIRED", "PENDING_PAYMENT"],
    ["CANCELLED", "CONFIRMED"],
    ["NO_SHOW", "COMPLETED"],
  ] as const) {
    assert.equal(canTransition(from, to), false, `${from} → ${to}`);
    assert.throws(
      () => assertTransition(from, to),
      (e) => e instanceof AppError && e.statusCode === 409,
    );
  }
});
