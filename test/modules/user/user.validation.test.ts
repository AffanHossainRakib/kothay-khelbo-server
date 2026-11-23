import assert from "node:assert/strict";
import { test } from "node:test";
import { userValidation } from "../../../src/modules/user/user.validation";

const ok = (data: unknown) => userValidation.updateMe.safeParse(data).success;

test("T2 (account): profile fields are optional but checked when sent", () => {
  assert.equal(ok({}), true); // a photo-only multipart request
  assert.equal(ok({ name: "Rafi Hasan" }), true);
  assert.equal(ok({ phone: "01712345678" }), true);
  assert.equal(ok({ name: "R" }), false);
  assert.equal(ok({ name: "x".repeat(61) }), false);
  assert.equal(ok({ phone: "0171234567" }), false);
  assert.equal(ok({ phone: "02712345678" }), false);
});

test("T2 (account): name is trimmed", () => {
  assert.equal(
    userValidation.updateMe.parse({ name: "  Rafi Hasan " }).name,
    "Rafi Hasan",
  );
});
