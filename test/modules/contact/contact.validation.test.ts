import assert from "node:assert/strict";
import { test } from "node:test";
import { contactValidation } from "../../../src/modules/contact/contact.validation";

const valid = {
  name: "  Rafi Hasan ",
  email: " Rafi@Example.com ",
  topic: "BOOKING",
  message: "  My booking for Saturday isn't showing.  ",
};

// Returns the field names that failed, so each case checks the right field.
const failedFields = (input: unknown) => {
  const result = contactValidation.send.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
};

test("T1: a valid message passes and is trimmed", () => {
  const parsed = contactValidation.send.parse(valid);
  assert.deepEqual(parsed, {
    name: "Rafi Hasan",
    email: "rafi@example.com",
    topic: "BOOKING",
    message: "My booking for Saturday isn't showing.",
  });
});

test("T1: a bad email fails on email", () => {
  assert.deepEqual(failedFields({ ...valid, email: "rafi@" }), ["email"]);
});

test("T1: a 9-character message fails on message", () => {
  assert.deepEqual(failedFields({ ...valid, message: "Too short" }), [
    "message",
  ]);
});

test("T1: an unknown topic fails on topic", () => {
  assert.deepEqual(failedFields({ ...valid, topic: "SALES" }), ["topic"]);
});

test("T1: a whitespace-only name fails on name", () => {
  assert.deepEqual(failedFields({ ...valid, name: "   " }), ["name"]);
});
