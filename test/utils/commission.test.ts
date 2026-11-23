import assert from "node:assert/strict";
import { test } from "node:test";
import { splitAmount } from "../../src/utils/commission";

test("T1 (payment): commission is whole taka and the two parts add up", () => {
  assert.deepEqual(splitAmount(4800, 10), {
    commission: 480,
    ownerEarning: 4320,
  });
  // 199.9 → 200, 199.5 → 200 (half rounds up)
  assert.deepEqual(splitAmount(1999, 10), {
    commission: 200,
    ownerEarning: 1799,
  });
  assert.deepEqual(splitAmount(1995, 10), {
    commission: 200,
    ownerEarning: 1795,
  });
  assert.deepEqual(splitAmount(1800, 0), { commission: 0, ownerEarning: 1800 });
  for (const amount of [1, 999, 2401, 7777]) {
    const { commission, ownerEarning } = splitAmount(amount, 12);
    assert.ok(Number.isInteger(commission));
    assert.equal(commission + ownerEarning, amount);
  }
});
