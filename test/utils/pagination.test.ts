import assert from "node:assert/strict";
import { test } from "node:test";
import { getPaginationParams } from "../../src/utils/pagination";

test("T1: defaults when nothing is given", () => {
  assert.deepEqual(getPaginationParams({}), {
    page: 1,
    limit: 10,
    skip: 0,
    sortBy: "createdAt",
    sortOrder: "desc",
  });
});

test("T2: parses valid query strings", () => {
  assert.deepEqual(
    getPaginationParams({
      page: "3",
      limit: "20",
      sortBy: "price",
      sortOrder: "asc",
    }),
    { page: 3, limit: 20, skip: 40, sortBy: "price", sortOrder: "asc" },
  );
});

test("T3: bad input falls back to defaults, limit is capped", () => {
  for (const page of ["abc", "-1", "0", "2.5", ""]) {
    assert.equal(getPaginationParams({ page }).page, 1, `page=${page}`);
  }
  assert.equal(getPaginationParams({ limit: "500" }).limit, 100);
  assert.equal(getPaginationParams({ limit: "abc" }).limit, 10);
  assert.equal(
    getPaginationParams({ sortOrder: "sideways" }).sortOrder,
    "desc",
  );
  assert.equal(getPaginationParams({ sortBy: "" }).sortBy, "createdAt");
});
