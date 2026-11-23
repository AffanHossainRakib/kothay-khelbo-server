import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldValidation } from "../../../src/modules/field/field.validation";
import { venueValidation } from "../../../src/modules/venue/venue.validation";

const AREA = "04f11da3-d708-4567-a30c-955ce3a40906";
const SPORT = "8869b7a0-eb09-4a52-9441-11fd4d49841e";
const field = {
  name: "Field A",
  sportId: SPORT,
  basePrice: 1800,
  peakPrice: 2400,
};
const venue = {
  name: "Aftabnagar Arena",
  areaId: AREA,
  address: "Block C, Road 4",
  openHour: 6,
  closeHour: 26,
  facilities: ["Parking"],
  fields: [field],
};

const paths = (
  schema: {
    safeParse: (d: unknown) => {
      success: boolean;
      error?: { issues: { path: PropertyKey[] }[] };
    };
  },
  data: unknown,
) => {
  const r = schema.safeParse(data);
  return r.success
    ? []
    : [...new Set(r.error!.issues.map((i) => i.path.join(".")))];
};

test("T2: a valid venue with fields passes", () => {
  assert.deepEqual(paths(venueValidation.create, venue), []);
});

test("T2: peak price below regular price is rejected", () => {
  assert.deepEqual(
    paths(fieldValidation.create, { ...field, peakPrice: 1200 }),
    ["peakPrice"],
  );
  assert.deepEqual(
    paths(fieldValidation.create, { ...field, peakPrice: 1800 }),
    [],
  );
  assert.deepEqual(
    paths(fieldValidation.update, { basePrice: 2000, peakPrice: 1500 }),
    ["peakPrice"],
  );
  assert.deepEqual(paths(fieldValidation.update, { peakPrice: 900 }), []); // checked in the service
});

test("T2: opening hours: close after open, past midnight allowed, max 24 h", () => {
  assert.deepEqual(paths(venueValidation.create, { ...venue, closeHour: 6 }), [
    "closeHour",
  ]);
  assert.deepEqual(
    paths(venueValidation.create, { ...venue, openHour: 5, closeHour: 30 }),
    ["closeHour"],
  );
  assert.deepEqual(
    paths(venueValidation.create, { ...venue, openHour: 6, closeHour: 30 }),
    [],
  );
  assert.deepEqual(paths(venueValidation.create, { ...venue, closeHour: 31 }), [
    "closeHour",
  ]);
});

test("T2: facilities from the fixed list; 1 to 10 fields", () => {
  assert.deepEqual(
    paths(venueValidation.create, { ...venue, facilities: ["Pool"] }),
    ["facilities.0"],
  );
  assert.deepEqual(paths(venueValidation.create, { ...venue, fields: [] }), [
    "fields",
  ]);
  assert.deepEqual(
    paths(venueValidation.create, { ...venue, fields: Array(11).fill(field) }),
    ["fields"],
  );
});

test("T2: rejecting needs a reason, approving doesn't", () => {
  assert.deepEqual(paths(venueValidation.approval, { status: "REJECTED" }), [
    "reason",
  ]);
  assert.deepEqual(paths(venueValidation.approval, { status: "APPROVED" }), []);
  assert.deepEqual(
    paths(venueValidation.approval, {
      status: "REJECTED",
      reason: "Photos are blurry",
    }),
    [],
  );
});

test("T2: search query parses comma lists and checks the price range", () => {
  const parsed = venueValidation.search.parse({
    area: "rampura,wari",
    minPrice: "500",
    page: "2",
  });
  assert.deepEqual(parsed.area, ["rampura", "wari"]);
  assert.equal(parsed.minPrice, 500);
  assert.equal(parsed.page, 2);
  assert.deepEqual(
    paths(venueValidation.search, { minPrice: "3000", maxPrice: "1000" }),
    ["maxPrice"],
  );
  assert.deepEqual(paths(venueValidation.search, { sortBy: "cheapest" }), [
    "sortBy",
  ]);
});

test("T2: an empty update is refused", () => {
  assert.equal(venueValidation.update.safeParse({}).success, false);
  assert.equal(
    venueValidation.update.safeParse({ name: "New name" }).success,
    true,
  );
});

test("T2: the map link must be http(s); an empty string clears it", () => {
  const ok = (mapUrl: string) =>
    venueValidation.update.safeParse({ mapUrl }).success;
  assert.equal(ok("https://maps.google.com/?q=wari"), true);
  assert.equal(ok(""), true);
  assert.equal(ok("javascript:alert(1)"), false);
  assert.equal(ok("ftp://example.com"), false);
});
