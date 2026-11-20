import path from "node:path";
import ejs from "ejs";
import config from "../config";
import { sendMail } from "../lib/mailer";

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

export const sendOtpEmail = async (
  email: string,
  code: string,
  minutes: number,
) => {
  const html = await renderEmail(
    "otp",
    {
      code,
      minutes,
      heading: "Confirm your email address",
      intro:
        "Enter this code on the sign-up page to confirm your email address and finish creating your account.",
    },
    {
      title: "Your verification code",
      preheader: `Your verification code is ${code}. It expires in ${minutes} minutes.`,
      footerNote: `This email was sent to ${email} because it was used to sign up for Kothay Khelbo.`,
    },
  );
  await sendMail(
    email,
    `${code} is your Kothay Khelbo verification code`,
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
