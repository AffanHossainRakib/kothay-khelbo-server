import assert from "node:assert/strict";
import { test } from "node:test";
import { fillSeries, rangeWindow, yearWindow } from "../../src/utils/series";

// 20:00 UTC on 21 Nov is already 22 Nov in Dhaka.
const now = new Date("2026-11-21T20:00:00Z");

test("T1 (stats): 7 and 30 day windows end today in Dhaka", () => {
  const w = rangeWindow("7d", now);
  assert.equal(w.unit, "day");
  assert.deepEqual([w.keys[0], w.keys.at(-1)], ["2026-11-16", "2026-11-22"]);
  // Dhaka midnight of 16 Nov = 18:00 UTC on 15 Nov.
  assert.equal(w.start.toISOString(), "2026-11-15T18:00:00.000Z");
  assert.equal(w.previousStart.toISOString(), "2026-11-08T18:00:00.000Z");
  assert.equal(rangeWindow("30d", now).keys.length, 30);
});

test("T1 (stats): 12 months run Dec last year to this month", () => {
  const w = rangeWindow("12m", now);
  assert.equal(w.unit, "month");
  assert.deepEqual([w.keys[0], w.keys.at(-1)], ["2025-12", "2026-11"]);
  assert.equal(w.keys.length, 12);
  assert.equal(yearWindow(2026).keys[0], "2026-01");
});

test("T1 (stats): missing buckets are zero", () => {
  const out = fillSeries(
    ["2026-11-20", "2026-11-21", "2026-11-22"],
    [{ key: "2026-11-21", revenue: 4800, bookings: 2 }],
    ["revenue", "bookings"],
  );
  assert.deepEqual(out, [
    { key: "2026-11-20", revenue: 0, bookings: 0 },
    { key: "2026-11-21", revenue: 4800, bookings: 2 },
    { key: "2026-11-22", revenue: 0, bookings: 0 },
  ]);
});
