import assert from "node:assert/strict";
import { test } from "node:test";
import { isRefundable } from "../../../src/modules/booking/booking.cancel";

// 7 PM Dhaka on 25 Nov = 13:00 UTC.
const start = Date.parse("2026-11-25T13:00:00Z");
const at = (msBefore: number) => new Date(start - msBefore);
const H = 3_600_000;

test("T1 (cancel): 24 hours or more before the start is refundable", () => {
  assert.equal(isRefundable("2026-11-25", 19, at(24 * H)), true); // exactly 24 h
  assert.equal(isRefundable("2026-11-25", 19, at(25 * H)), true);
  assert.equal(isRefundable("2026-11-25", 19, at(24 * H - 60_000)), false); // 23 h 59 m
  assert.equal(isRefundable("2026-11-25", 19, at(H)), false);
});

test("T1 (cancel): after-midnight hours use their real start time", () => {
  // Hour 25 on the 25th is 1 AM on the 26th Dhaka = 19:00 UTC on the 25th.
  const oneAm = Date.parse("2026-11-25T19:00:00Z");
  assert.equal(isRefundable("2026-11-25", 25, new Date(oneAm - 24 * H)), true);
  assert.equal(isRefundable("2026-11-25", 25, new Date(oneAm - 23 * H)), false);
});
