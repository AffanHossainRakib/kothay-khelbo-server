import assert from "node:assert/strict";
import { test } from "node:test";
import { authValidation } from "../../../src/modules/auth/auth.validation";

const valid = {
  name: "Rahim Uddin",
  email: "rahim@example.com",
  password: "khelbo123",
  phone: "01712345678",
};

// Returns the paths of every failing field, e.g. ["password"].
const failingPaths = (data: unknown) => {
  const result = authValidation.register.safeParse(data);
  return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
};

test("T1: valid registration passes", () => {
  assert.deepEqual(failingPaths(valid), []);
});

test("T1: each bad field fails at its own path", () => {
  assert.deepEqual(failingPaths({ ...valid, email: "not-an-email" }), [
    "email",
  ]);
  assert.deepEqual(failingPaths({ ...valid, password: "short1" }), [
    "password",
  ]);
  assert.deepEqual(failingPaths({ ...valid, password: "nodigitshere" }), [
    "password",
  ]);
  assert.deepEqual(failingPaths({ ...valid, password: "12345678" }), [
    "password",
  ]);
  assert.deepEqual(failingPaths({ ...valid, phone: "01212345678" }), ["phone"]);
  assert.deepEqual(failingPaths({ ...valid, phone: "0171234567" }), ["phone"]);
});

test("T1: a 73-character password is rejected (bcrypt limit is 72)", () => {
  const p72 = `a1${"x".repeat(70)}`;
  assert.deepEqual(failingPaths({ ...valid, password: p72 }), []);
  assert.deepEqual(failingPaths({ ...valid, password: `${p72}x` }), [
    "password",
  ]);
});

test("T1: email is trimmed and lowercased", () => {
  const result = authValidation.register.parse({
    ...valid,
    email: "  Rahim@Example.COM ",
  });
  assert.equal(result.email, "rahim@example.com");
});

test("T1: OTP must be exactly 6 digits", () => {
  const ok = (otp: string) =>
    authValidation.verifyEmail.safeParse({ email: valid.email, otp }).success;
  assert.equal(ok("123456"), true);
  assert.equal(ok("12345"), false);
  assert.equal(ok("1234567"), false);
  assert.equal(ok("12345a"), false);
});

// Feature 2 (account): password endpoints.
const ok = (schema: keyof typeof authValidation, data: unknown) =>
  authValidation[schema].safeParse(data).success;

test("T1 (account): change password needs a new, valid, different password", () => {
  assert.equal(
    ok("changePassword", {
      currentPassword: "old-pass1",
      newPassword: "khelbo123",
    }),
    true,
  );
  assert.equal(
    ok("changePassword", {
      currentPassword: "khelbo123",
      newPassword: "khelbo123",
    }),
    false,
  );
  assert.equal(
    ok("changePassword", { currentPassword: "", newPassword: "khelbo123" }),
    false,
  );
  assert.equal(
    ok("changePassword", { currentPassword: "x", newPassword: "short1" }),
    false,
  );
});

test("T1 (account): reset needs email, a 6-digit code and a valid password", () => {
  const reset = { email: "a@b.com", otp: "123456", newPassword: "khelbo123" };
  assert.equal(ok("resetPassword", reset), true);
  assert.equal(ok("resetPassword", { ...reset, otp: "12345" }), false);
  assert.equal(
    ok("resetPassword", { ...reset, newPassword: "nodigits" }),
    false,
  );
  assert.equal(ok("resetPassword", { ...reset, email: "nope" }), false);
});

test("T1 (account): forgot and set password", () => {
  assert.equal(ok("forgotPassword", { email: " A@B.com " }), true);
  assert.equal(ok("forgotPassword", { email: "" }), false);
  assert.equal(ok("setPassword", { newPassword: "khelbo123" }), true);
  assert.equal(ok("setPassword", { newPassword: "12345678" }), false);
});
