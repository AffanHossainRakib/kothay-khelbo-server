import assert from "node:assert/strict";
import { test } from "node:test";
import { refundValidation as v } from "../../../src/modules/refund/refund.validation";

test("T2 (refund): rejecting needs a note, approving doesn't", () => {
  assert.equal(v.decide.safeParse({ status: "APPROVED" }).success, true);
  assert.equal(v.decide.safeParse({ status: "REJECTED" }).success, false);
  assert.equal(
    v.decide.safeParse({ status: "REJECTED", note: "  ok " }).success,
    false,
  );
  assert.equal(
    v.decide.safeParse({
      status: "REJECTED",
      note: "Cancelled twice this month",
    }).success,
    true,
  );
  assert.equal(v.decide.safeParse({ status: "PENDING" }).success, false);
});
