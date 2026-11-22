import assert from "node:assert/strict";
import { test } from "node:test";
import { isDemoEmail } from "../../src/constants/demoAccounts";

test("T7 (account): the three demo emails are recognised in any case", () => {
  assert.equal(isDemoEmail("player@kothaykhelbo.demo"), true);
  assert.equal(isDemoEmail("Owner@KothayKhelbo.demo "), true);
  assert.equal(isDemoEmail("admin@kothaykhelbo.demo"), true);
  assert.equal(isDemoEmail("rafi@example.com"), false);
  assert.equal(isDemoEmail("player@kothaykhelbo.demo.evil.com"), false);
});
