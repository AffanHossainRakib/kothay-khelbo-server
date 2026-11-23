import assert from "node:assert/strict";
import { test } from "node:test";
import { password } from "../../src/modules/auth/auth.validation";
import { generateTempPassword } from "../../src/utils/tempPassword";

test("T1 (owner): temporary passwords are readable and pass the password rule", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const p = generateTempPassword();
    assert.match(p, /^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/);
    assert.doesNotMatch(p, /[01OIl]/);
    assert.ok(password.safeParse(p).success, p);
    seen.add(p);
  }
  assert.equal(seen.size, 200);
});
