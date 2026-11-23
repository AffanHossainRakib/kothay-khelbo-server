import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkValidation,
  newTranId,
} from "../../../src/modules/payment/payment.check";

const payment = { tranId: "KK-20261122-8F2A1C", amount: 4800 };
const good = {
  status: "VALID",
  tran_id: payment.tranId,
  amount: "4800.00",
  currency: "BDT",
};

test("T2 (payment): a matching VALID or VALIDATED response passes", () => {
  assert.equal(checkValidation(good, payment), null);
  assert.equal(
    checkValidation({ ...good, status: "VALIDATED" }, payment),
    null,
  );
});

test("T2 (payment): anything that doesn't match is refused with a reason", () => {
  for (const bad of [
    { ...good, status: "INVALID_TRANSACTION" },
    { ...good, amount: "10.00" }, // amount tampering
    { ...good, amount: "4800.50" },
    { ...good, tran_id: "KK-20261122-000000" }, // someone else's payment
    { ...good, currency: "USD" },
    { status: "VALID" }, // fields missing
  ]) {
    assert.equal(
      typeof checkValidation(bad, payment),
      "string",
      JSON.stringify(bad),
    );
  }
});

test("T2 (payment): tranId has the Dhaka date and 6 random hex characters", () => {
  // 20:00 UTC on 21 Nov is 2 AM on 22 Nov in Dhaka.
  const id = newTranId(new Date("2026-11-21T20:00:00Z"));
  assert.match(id, /^KK-20261122-[0-9A-F]{6}$/);
  assert.notEqual(newTranId(), newTranId());
});
