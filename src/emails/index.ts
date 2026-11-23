import path from "node:path";
import ejs from "ejs";
import config from "../config";
import { sendMail } from "../lib/mailer";
import type { TContactInput } from "../modules/contact/contact.validation";
import {
  formatBusinessDate,
  formatHourRange,
  formatMoney,
} from "../utils/format";
import type { OtpPurpose } from "../utils/otp";

// Templates are read from disk relative to the project root. That works in dev
// and tests (run from the root) and on Vercel, where vercel.json's
// `includeFiles` ships this folder next to the bundled code.
const TEMPLATE_DIR = path.join(process.cwd(), "src", "emails", "templates");

// The one accent colour used in emails (buttons, links). Keep it in step with
// the web app's --primary once the colour palette is chosen.
const BRAND_COLOR = "#15803d";

// Each template and the data it needs. A typo in a name or a missing field is a type error.
type TTemplates = {
  otp: {
    code: string;
    heading: string;
    intro: string;
    minutes: number;
  };
  welcome: {
    name: string;
    ctaUrl: string;
  };
  contact: {
    topicLabel: string;
    name: string;
    email: string;
    message: string;
  };
  "account-invite": {
    name: string;
    heading: string;
    intro: string;
    email: string;
    password: string;
    loginUrl: string;
  };
  "booking-confirmed": {
    name: string;
    venue: string;
    field: string;
    when: string;
    amount: string;
    tranId: string;
    ctaUrl: string;
  };
  "application-update": {
    name: string;
    heading: string;
    paragraphs: string[];
    reason: string | null;
    ctaLabel: string;
    ctaUrl: string;
  };
};

type TFrame = {
  title: string;
  preheader: string;
  footerNote: string;
};

// Renders the template's body, then wraps it in the shared layout.
// `<%= %>` escapes values, so a name like "<script>" shows as text, never as HTML.
export const renderEmail = async <T extends keyof TTemplates>(
  template: T,
  data: TTemplates[T],
  frame: TFrame,
) => {
  const shared = { brand: BRAND_COLOR, siteUrl: config.client_url };
  // Cache compiled templates in production; re-read them in dev so edits show at once.
  const options = { cache: config.node_env === "production" };
  const body = await ejs.renderFile(
    path.join(TEMPLATE_DIR, `${template}.ejs`),
    { ...shared, ...data },
    options,
  );
  return ejs.renderFile(
    path.join(TEMPLATE_DIR, "layout.ejs"),
    { ...shared, ...frame, body },
    options,
  );
};

// The wording of the code email for each reason a code is sent.
export const OTP_COPY: Record<
  OtpPurpose,
  { heading: string; intro: string; title: string; reason: string }
> = {
  register: {
    heading: "Confirm your email address",
    intro:
      "Enter this code on the sign-up page to confirm your email address and finish creating your account.",
    title: "Your verification code",
    reason: "it was used to sign up for Kothay Khelbo",
  },
  reset: {
    heading: "Reset your password",
    intro:
      "Enter this code on the reset page, then choose a new password. If you didn't ask to reset your password, ignore this email: your password stays the same.",
    title: "Your password reset code",
    reason:
      "someone asked to reset the password of the Kothay Khelbo account that uses it",
  },
  "owner-application": {
    heading: "Confirm your email to apply",
    intro:
      "Enter this code on the venue application page to confirm your email address. Then you can fill in your details and your venue.",
    title: "Your application code",
    reason: "it was used to apply as a venue owner on Kothay Khelbo",
  },
};

export const sendOtpEmail = async (
  email: string,
  code: string,
  minutes: number,
  purpose: OtpPurpose = "register",
) => {
  const copy = OTP_COPY[purpose];
  const html = await renderEmail(
    "otp",
    { code, minutes, heading: copy.heading, intro: copy.intro },
    {
      title: copy.title,
      preheader: `Your code is ${code}. It expires in ${minutes} minutes.`,
      footerNote: `This email was sent to ${email} because ${copy.reason}.`,
    },
  );
  await sendMail(
    email,
    `${code} is your Kothay Khelbo ${purpose === "reset" ? "password reset" : purpose === "owner-application" ? "application" : "verification"} code`,
    html,
  );
};

export const sendWelcomeEmail = async (email: string, name: string) => {
  const html = await renderEmail(
    "welcome",
    { name, ctaUrl: `${config.client_url}/venues` },
    {
      title: "Welcome to Kothay Khelbo",
      preheader:
        "Your account is ready. Find a free turf near you and book it online.",
      footerNote: `This email was sent to ${email} because a Kothay Khelbo account was created with it.`,
    },
  );
  await sendMail(email, "Welcome to Kothay Khelbo", html);
};

const CONTACT_TOPIC_LABELS: Record<TContactInput["topic"], string> = {
  BOOKING: "Booking problem",
  REFUND: "Refund",
  LISTING: "Listing a venue",
  OTHER: "Other",
};

// Goes to the team inbox; Reply-To is the sender so a reply reaches them directly.
export const sendContactEmail = async (inbox: string, input: TContactInput) => {
  const topicLabel = CONTACT_TOPIC_LABELS[input.topic];
  const html = await renderEmail(
    "contact",
    {
      topicLabel,
      name: input.name,
      email: input.email,
      message: input.message,
    },
    {
      title: `Contact form: ${topicLabel}`,
      preheader: `${input.name}: ${input.message.slice(0, 90)}`,
      footerNote: "Sent from the contact form on the Kothay Khelbo website.",
    },
  );
  await sendMail(inbox, `[Contact] ${topicLabel} from ${input.name}`, html, {
    replyTo: input.email,
  });
};

// ---- Owner applications and invited accounts (feature 4)

// Approved owner or new admin: the login email and a temporary password that
// must be changed on first login.
export const sendAccountInviteEmail = async (
  kind: "owner" | "admin",
  to: { email: string; name: string },
  password: string,
  venueName?: string,
) => {
  const owner = kind === "owner";
  const heading = owner
    ? "Your venue is approved"
    : "You've been added as an admin";
  const html = await renderEmail(
    "account-invite",
    {
      name: to.name,
      heading,
      intro: owner
        ? `${venueName} is now live on Kothay Khelbo and players can book it. Log in with the details below to manage bookings, block hours and see your earnings.`
        : "An admin created a Kothay Khelbo admin account for you. Log in with the details below to review venues, users and payments.",
      email: to.email,
      password,
      loginUrl: `${config.client_url}/login`,
    },
    {
      title: heading,
      preheader: "Log in with your temporary password, then choose your own.",
      footerNote: owner
        ? `This email was sent to ${to.email} because an owner application with this address was approved.`
        : `This email was sent to ${to.email} because an admin account was created with it.`,
    },
  );
  await sendMail(to.email, `${heading}: your Kothay Khelbo login`, html);
};

// Application received, or rejected with the admin's reason.
export const sendApplicationUpdateEmail = async (
  kind: "received" | "rejected",
  to: { email: string; name: string },
  venueName: string,
  reason?: string,
) => {
  const received = kind === "received";
  const heading = received
    ? "We've received your application"
    : "Your application wasn't approved";
  const html = await renderEmail(
    "application-update",
    {
      name: to.name,
      heading,
      paragraphs: received
        ? [
            `Thanks for applying to list ${venueName} on Kothay Khelbo.`,
            "Our team checks the trade licence and photos, usually within one working day. We'll email you as soon as it's decided; if approved, that email has your login.",
          ]
        : [
            `We couldn't approve ${venueName} this time.`,
            "You can fix the issue below and apply again with the same email address.",
          ],
      reason: reason ?? null,
      ctaLabel: received ? "How listing works" : "Apply again",
      ctaUrl: received
        ? `${config.client_url}/how-it-works`
        : `${config.client_url}/list-your-venue`,
    },
    {
      title: heading,
      preheader: received
        ? `${venueName}: we'll email you once it's reviewed.`
        : `${venueName}: see what to fix and apply again.`,
      footerNote: `This email was sent to ${to.email} because it was used to apply as a venue owner on Kothay Khelbo.`,
    },
  );
  await sendMail(to.email, `${heading}: ${venueName}`, html);
};

// ---- Payments (feature 6)

export type TPaidBooking = {
  email: string;
  name: string;
  venue: string;
  field: string;
  date: Date;
  startHour: number;
  hours: number;
  amount: number;
  tranId: string;
};

export const sendBookingConfirmedEmail = async (b: TPaidBooking) => {
  const when = `${formatBusinessDate(b.date)}, ${formatHourRange(b.startHour, b.hours)}`;
  const html = await renderEmail(
    "booking-confirmed",
    {
      name: b.name,
      venue: b.venue,
      field: b.field,
      when,
      amount: formatMoney(b.amount),
      tranId: b.tranId,
      ctaUrl: `${config.client_url}/dashboard`,
    },
    {
      title: "Your booking is confirmed",
      preheader: `${b.venue}, ${when}. Paid ${formatMoney(b.amount)}.`,
      footerNote: `This email was sent to ${b.email} because a booking was paid with this Kothay Khelbo account.`,
    },
  );
  await sendMail(b.email, `Booking confirmed: ${b.venue}, ${when}`, html);
};

// The payment arrived after the 10-minute hold ended and someone else had
// booked those hours meanwhile. Reuses the generic heading + paragraphs + button template.
export const sendLatePaymentEmail = async (b: TPaidBooking) => {
  const when = `${formatBusinessDate(b.date)}, ${formatHourRange(b.startHour, b.hours)}`;
  const html = await renderEmail(
    "application-update",
    {
      name: b.name,
      heading: "Your payment arrived after the hold ended",
      paragraphs: [
        `We received ${formatMoney(b.amount)} for ${b.venue} (${b.field}), ${when}, but the 10-minute hold had already ended and another player booked those hours.`,
        `So this booking isn't confirmed. Your payment will be refunded in full. Transaction: ${b.tranId}.`,
      ],
      reason: null,
      ctaLabel: "Find other hours",
      ctaUrl: `${config.client_url}/venues`,
    },
    {
      title: "Payment received, booking not confirmed",
      preheader: `A refund of ${formatMoney(b.amount)} will follow.`,
      footerNote: `This email was sent to ${b.email} because a payment was made with this Kothay Khelbo account.`,
    },
  );
  await sendMail(b.email, `Refund coming: ${b.venue}, ${when}`, html);
};

// ---- Refunds (feature 7)

export const sendRefundDecisionEmail = async (
  approved: boolean,
  b: TPaidBooking & { note?: string },
) => {
  const when = `${formatBusinessDate(b.date)}, ${formatHourRange(b.startHour, b.hours)}`;
  const heading = approved
    ? "Your refund is approved"
    : "Your refund request wasn't approved";
  const html = await renderEmail(
    "application-update",
    {
      name: b.name,
      heading,
      paragraphs: approved
        ? [
            `We've approved the refund of ${formatMoney(b.amount)} for ${b.venue} (${b.field}), ${when}.`,
            `The money goes back to the account you paid from, usually within 7 to 10 working days. Transaction: ${b.tranId}.`,
          ]
        : [
            `We couldn't approve the refund of ${formatMoney(b.amount)} for ${b.venue} (${b.field}), ${when}.`,
            "Reply to this email or use the contact form if you think this is wrong.",
          ],
      reason: approved ? null : (b.note ?? null),
      ctaLabel: "My bookings",
      ctaUrl: `${config.client_url}/dashboard`,
    },
    {
      title: heading,
      preheader: `${b.venue}, ${when}: ${formatMoney(b.amount)}.`,
      footerNote: `This email was sent to ${b.email} because a refund was requested for a booking on this Kothay Khelbo account.`,
    },
  );
  await sendMail(b.email, `${heading}: ${b.venue}`, html);
};
