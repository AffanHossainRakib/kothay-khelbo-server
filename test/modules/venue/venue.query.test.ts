import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError } from "../../../src/errors/AppError";
import { cacheKey } from "../../../src/modules/venue/venue.cache";
import {
  assertVenueOwner,
  buildVenueQuery,
} from "../../../src/modules/venue/venue.query";

test("T1: no filters → only approved, not deleted, with an active field; top rated first", () => {
  const { where, orderBy } = buildVenueQuery({});
  assert.deepEqual(where, {
    status: "APPROVED",
    deletedAt: null,
    fields: { some: { deletedAt: null } },
  });
  assert.deepEqual(orderBy, [
    { ratingAvg: "desc" },
    { ratingCount: "desc" },
    { id: "asc" },
  ]);
});

test("T1: area, sport and price filters combine on the same field", () => {
  const { where } = buildVenueQuery({
    area: ["rampura", "wari"],
    sport: ["football"],
    minPrice: 1000,
    maxPrice: 2000,
    searchTerm: "arena",
  });
  assert.deepEqual(where.area, { slug: { in: ["rampura", "wari"] } });
  assert.deepEqual(where.fields, {
    some: {
      deletedAt: null,
      sport: { slug: { in: ["football"] } },
      basePrice: { gte: 1000, lte: 2000 },
    },
  });
  assert.equal(where.OR?.length, 2);
});

test("T1: sort options map to columns with a stable tie-breaker", () => {
  assert.deepEqual(buildVenueQuery({ sortBy: "price" }).orderBy, [
    { minPrice: "asc" },
    { id: "asc" },
  ]);
  assert.deepEqual(
    buildVenueQuery({ sortBy: "price", sortOrder: "desc" }).orderBy[0],
    { minPrice: "desc" },
  );
  assert.deepEqual(buildVenueQuery({ sortBy: "newest" }).orderBy[0], {
    createdAt: "desc",
  });
});

test("T1: only a max price leaves the minimum open", () => {
  const { where } = buildVenueQuery({ maxPrice: 1500 });
  assert.deepEqual(where.fields, {
    some: { deletedAt: null, basePrice: { gte: undefined, lte: 1500 } },
  });
});

const statusOf = (fn: () => unknown) => {
  try {
    fn();
    return 200;
  } catch (error) {
    assert.ok(error instanceof AppError);
    return error.statusCode;
  }
};

test("T3: ownership guard → 404 missing or deleted, 403 another owner", () => {
  assert.equal(
    statusOf(() => assertVenueOwner(null, "u1")),
    404,
  );
  assert.equal(
    statusOf(() =>
      assertVenueOwner({ ownerId: "u1", deletedAt: new Date() }, "u1"),
    ),
    404,
  );
  assert.equal(
    statusOf(() => assertVenueOwner({ ownerId: "u2", deletedAt: null }, "u1")),
    403,
  );
  assert.equal(
    statusOf(() => assertVenueOwner({ ownerId: "u1", deletedAt: null }, "u1")),
    200,
  );
});

test("T7 (unit): the cache key ignores parameter order and empty values", () => {
  assert.equal(
    cacheKey("3", { sport: ["football"], area: ["wari"], page: 1 }),
    cacheKey("3", {
      page: 1,
      area: ["wari"],
      sport: ["football"],
      minPrice: undefined,
    }),
  );
  assert.notEqual(cacheKey("3", { page: 1 }), cacheKey("4", { page: 1 }));
});

test("T10 (booking): fully booked venues are left out for a date", () => {
  const { where } = buildVenueQuery({}, ["v1", "v2"]);
  assert.deepEqual(where.id, { notIn: ["v1", "v2"] });
  assert.equal(buildVenueQuery({}).where.id, undefined);
});
