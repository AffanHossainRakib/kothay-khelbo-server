import assert from "node:assert/strict";
import { test } from "node:test";
import { renderEmail } from "../../src/emails";

const frame = {
  title: "Test",
  preheader: "Preview line",
  footerNote: "Footer note",
};

test("T18: OTP email shows the code inside the shared layout", async () => {
  const html = await renderEmail(
    "otp",
    { code: "482913", heading: "Verify", intro: "Use this code", minutes: 10 },
    frame,
  );
  assert.match(html, /482913/);
  assert.match(html, /10 minutes/);
  assert.match(html, /Kothay Khelbo/); // layout header
  assert.match(html, /Preview line/); // preheader
  assert.match(html, /Footer note/);
});

test("T18: welcome email shows the name and links to the venues page", async () => {
  const html = await renderEmail(
    "welcome",
    { name: "Rahim", ctaUrl: "http://localhost:3000/venues" },
    frame,
  );
  assert.match(html, /Welcome to Kothay Khelbo, Rahim/);
  assert.match(html, /href="http:\/\/localhost:3000\/venues"/);
});

test("T18: a name containing HTML is escaped, never rendered", async () => {
  const html = await renderEmail(
    "welcome",
    { name: "<script>alert(1)</script>", ctaUrl: "http://x" },
    frame,
  );
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});
