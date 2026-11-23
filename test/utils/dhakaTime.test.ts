import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  isPeak,
  slotStart,
  todayInDhaka,
} from "../../src/utils/dhakaTime";
import { priceHours } from "../../src/utils/pricing";

test("T1 (booking): today in Dhaka flips at 6 PM UTC", () => {
  assert.equal(todayInDhaka(new Date("2026-11-22T17:59:00Z")), "2026-11-22");
  assert.equal(todayInDhaka(new Date("2026-11-22T18:00:00Z")), "2026-11-23");
});

test("T1 (booking): slot start is Dhaka time; hours past midnight stay on the business date", () => {
  // 7 PM Dhaka = 1 PM UTC
  assert.equal(
    slotStart("2026-12-05", 19).toISOString(),
    "2026-12-05T13:00:00.000Z",
  );
  // hour 25 on 5 Dec = 1 AM on 6 Dec Dhaka = 7 PM UTC on 5 Dec
  assert.equal(
    slotStart("2026-12-05", 25).toISOString(),
    "2026-12-05T19:00:00.000Z",
  );
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("T1 (booking): peak = 6 PM onwards (incl. after midnight) and all day Fri/Sat", () => {
  // 2026-12-02 is a Wednesday, 2026-12-04 a Friday, 2026-12-05 a Saturday, 2026-12-06 a Sunday
  assert.equal(isPeak("2026-12-02", 17), false);
  assert.equal(isPeak("2026-12-02", 18), true);
  assert.equal(isPeak("2026-12-02", 25), true);
  assert.equal(isPeak("2026-12-04", 7), true);
  assert.equal(isPeak("2026-12-05", 10), true);
  assert.equal(isPeak("2026-12-06", 10), false);
});

const field = { basePrice: 1800, peakPrice: 2400 };

test("T2 (booking): a weekday afternoon into the evening mixes base and peak", () => {
  const { amount, breakdown } = priceHours(field, "2026-12-02", 17, 3);
  assert.equal(amount, 1800 + 2400 + 2400);
  assert.deepEqual(
    breakdown.map((l) => l.isPeak),
    [false, true, true],
  );
});

test("T2 (booking): after midnight and Fridays are peak", () => {
  assert.equal(priceHours(field, "2026-12-02", 24, 2).amount, 4800);
  assert.equal(priceHours(field, "2026-12-04", 8, 1).amount, 2400);
  assert.equal(priceHours(field, "2026-12-06", 8, 2).amount, 3600);
});
