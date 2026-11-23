import assert from "node:assert/strict";
import { test } from "node:test";
import { bookingValidation as v } from "../../../src/modules/booking/booking.validation";
import { slotValidation } from "../../../src/modules/slot/slot.validation";

const FIELD = "f0000000-0000-4000-8000-000000000101";
const ok = (data: unknown) => v.create.safeParse(data).success;

test("T4 (booking): 1 to 3 hours, hours 0-29, a real YYYY-MM-DD date", () => {
  const base = { fieldId: FIELD, date: "2026-12-05", startHour: 19, hours: 2 };
  assert.equal(ok(base), true);
  assert.equal(ok({ ...base, hours: 0 }), false);
  assert.equal(ok({ ...base, hours: 4 }), false);
  assert.equal(ok({ ...base, startHour: 30 }), false);
  assert.equal(ok({ ...base, startHour: 25 }), true); // 1 AM, same business date
  assert.equal(ok({ ...base, date: "05-12-2026" }), false);
  assert.equal(ok({ ...base, date: "2026-02-30" }), false);
});

test("T4 (booking): owners may only mark played or no-show", () => {
  assert.equal(v.ownerStatus.safeParse({ status: "COMPLETED" }).success, true);
  assert.equal(v.ownerStatus.safeParse({ status: "CONFIRMED" }).success, false);
});

test("T4 (booking): a block needs a reason from the list", () => {
  const block = {
    date: "2026-12-05",
    startHour: 7,
    hours: 2,
    reason: "MAINTENANCE",
  };
  assert.equal(slotValidation.blockCreate.safeParse(block).success, true);
  assert.equal(
    slotValidation.blockCreate.safeParse({ ...block, reason: "HOLIDAY" })
      .success,
    false,
  );
});
