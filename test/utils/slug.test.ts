import assert from "node:assert/strict";
import { test } from "node:test";
import { toSlug } from "../../src/utils/slug";

test("T4: names become URL slugs", () => {
  assert.equal(toSlug("Box Cricket"), "box-cricket");
  assert.equal(toSlug("  Wari / Old Dhaka "), "wari-old-dhaka");
  assert.equal(toSlug("Football"), "football");
});
