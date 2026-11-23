import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewValidation as v } from "../../../src/modules/review/review.validation";

const bookingId = "b0000000-0000-4000-8000-000000000001";
const ok = (data: object) => v.create.safeParse({ bookingId, ...data }).success;

test("T3 (review): 1 to 5 whole stars, comment up to 500 characters", () => {
  assert.equal(ok({ rating: 5 }), true);
  assert.equal(ok({ rating: 1, comment: "Good lights, clean turf" }), true);
  assert.equal(ok({ rating: 0 }), false);
  assert.equal(ok({ rating: 6 }), false);
  assert.equal(ok({ rating: 4.5 }), false);
  assert.equal(ok({ rating: 4, comment: "x".repeat(501) }), false);
  assert.equal(ok({ rating: 4, comment: "x".repeat(500) }), true);
});
