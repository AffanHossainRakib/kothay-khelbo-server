import assert from "node:assert/strict";
import { test } from "node:test";
import { paymentValidation as v } from "../../../src/modules/payment/payment.validation";

test("T3 (payment): initiate needs a booking uuid", () => {
  assert.equal(
    v.initiate.safeParse({ bookingId: "b0000000-0000-4000-8000-000000000001" })
      .success,
    true,
  );
  assert.equal(v.initiate.safeParse({ bookingId: "123" }).success, false);
  assert.equal(v.initiate.safeParse({}).success, false);
});

test("T3 (payment): lists accept known statuses and at most 50 rows", () => {
  assert.equal(
    v.myList.safeParse({ status: "PAID", limit: "20" }).success,
    true,
  );
  assert.equal(v.myList.safeParse({ status: "DONE" }).success, false);
  assert.equal(v.myList.safeParse({ limit: "51" }).success, false);
  assert.equal(
    v.adminList.safeParse({ searchTerm: " rafi " }).data?.searchTerm,
    "rafi",
  );
});

test("T3 (payment): tranId param must look like ours", () => {
  assert.equal(
    v.tranIdParams.safeParse({ tranId: "KK-20261122-8F2A1C" }).success,
    true,
  );
  assert.equal(v.tranIdParams.safeParse({ tranId: "../users" }).success, false);
});
