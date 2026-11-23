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

test("T3 (contact): the message is escaped, keeps line breaks and shows the sender", async () => {
  const html = await renderEmail(
    "contact",
    {
      topicLabel: "Refund",
      name: "Mitu Akter",
      email: "mitu@example.com",
      message: "Line one\nLine two <b>bold</b>",
    },
    frame,
  );
  assert.match(html, /New message: Refund/);
  assert.match(html, /Mitu Akter/);
  assert.match(html, /mitu@example.com/);
  assert.match(html, /Line one\nLine two &lt;b&gt;bold&lt;\/b&gt;/);
  assert.match(html, /white-space:pre-wrap/);
  assert.match(html, /Footer note/); // inside the shared layout
});

test("T6 (account): the reset code email uses reset wording, not sign-up", async () => {
  const { OTP_COPY } = await import("../../src/emails");
  const html = await renderEmail(
    "otp",
    {
      code: "123456",
      minutes: 10,
      heading: OTP_COPY.reset.heading,
      intro: OTP_COPY.reset.intro,
    },
    frame,
  );
  assert.match(html, /Reset your password/);
  assert.doesNotMatch(html, /sign-up page/);
});

test("T4 (owner): the invite email shows the temporary password and a login link", async () => {
  const html = await renderEmail(
    "account-invite",
    {
      name: "Karim",
      heading: "Your venue is approved",
      intro: "Aftabnagar Arena is now live.",
      email: "karim@example.com",
      password: "Kx7m-Pq4t-Wz9r",
      loginUrl: "http://localhost:3000/login",
    },
    frame,
  );
  assert.match(html, /Kx7m-Pq4t-Wz9r/);
  assert.match(html, /href="http:\/\/localhost:3000\/login"/);
  assert.match(html, /Hi Karim/);
});

test("T4 (owner): the rejection email shows the reason, escaped", async () => {
  const html = await renderEmail(
    "application-update",
    {
      name: "Karim",
      heading: "Your application wasn't approved",
      paragraphs: ["We couldn't approve it."],
      reason: "Licence <b>unreadable</b>",
      ctaLabel: "Apply again",
      ctaUrl: "http://localhost:3000/list-your-venue",
    },
    frame,
  );
  assert.match(html, /Licence &lt;b&gt;unreadable&lt;\/b&gt;/);
  assert.match(html, /Apply again/);
  assert.match(html, /We couldn(&#39;|')t approve it\./);
});

test("T4 (owner): the received email has no reason box", async () => {
  const html = await renderEmail(
    "application-update",
    {
      name: "Karim",
      heading: "We've received your application",
      paragraphs: ["Thanks."],
      reason: null,
      ctaLabel: "How listing works",
      ctaUrl: "http://x",
    },
    frame,
  );
  assert.doesNotMatch(html, /Reason from our team/);
});
