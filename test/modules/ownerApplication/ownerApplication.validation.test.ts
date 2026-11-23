import assert from "node:assert/strict";
import { test } from "node:test";
import { ownerApplicationValidation as v } from "../../../src/modules/ownerApplication/ownerApplication.validation";
import { userValidation } from "../../../src/modules/user/user.validation";

const AREA = "04f11da3-d708-4567-a30c-955ce3a40906";
const SPORT = "8869b7a0-eb09-4a52-9441-11fd4d49841e";
const application = {
  owner: {
    name: "Karim Uddin",
    phone: "01811223344",
    tradeLicenseNumber: "TRAD/DSCC/12345",
  },
  venue: {
    name: "Aftabnagar Arena",
    areaId: AREA,
    address: "Block C, Road 4",
    openHour: 6,
    closeHour: 26,
    fields: [
      { name: "Field A", sportId: SPORT, basePrice: 1800, peakPrice: 2400 },
    ],
  },
};

const paths = (
  schema: typeof v.submit | typeof v.decide | typeof userValidation.createAdmin,
  data: unknown,
) => {
  const r = schema.safeParse(data);
  return r.success
    ? []
    : [...new Set(r.error.issues.map((i) => i.path.join(".")))];
};

test("T2 (owner): a complete application passes", () => {
  assert.deepEqual(paths(v.submit, application), []);
});

test("T2 (owner): owner details are checked", () => {
  assert.deepEqual(
    paths(v.submit, {
      ...application,
      owner: { name: "K", phone: "123", tradeLicenseNumber: "ab" },
    }),
    ["owner.name", "owner.phone", "owner.tradeLicenseNumber"],
  );
});

test("T2 (owner): the venue part uses the venue rules", () => {
  const venue = {
    ...application.venue,
    fields: [{ ...application.venue.fields[0], peakPrice: 100 }],
  };
  assert.deepEqual(paths(v.submit, { ...application, venue }), [
    "venue.fields.0.peakPrice",
  ]);
});

test("T3 (owner): rejecting an application needs a reason", () => {
  assert.deepEqual(paths(v.decide, { status: "REJECTED" }), ["reason"]);
  assert.deepEqual(paths(v.decide, { status: "APPROVED" }), []);
});

test("T10 (owner): a new admin needs a name and email; phone is optional", () => {
  assert.deepEqual(
    paths(userValidation.createAdmin, {
      name: "Nabila Rahman",
      email: "nabila@example.com",
    }),
    [],
  );
  assert.deepEqual(
    paths(userValidation.createAdmin, { name: "N", email: "x" }),
    ["name", "email"],
  );
});
