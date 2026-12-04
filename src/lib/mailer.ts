import nodemailer from "nodemailer";
import config from "../config";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: config.smtp_user,
    pass: config.smtp_pass,
  },
});

// Await it, or wrap it in waitUntil (@vercel/functions): on Vercel the function
// can freeze right after the response is sent, so a bare fire-and-forget email
// might never leave.
export const sendMail = async (
  to: string,
  subject: string,
  html: string,
  options: { replyTo?: string } = {},
) => {
  await transporter.sendMail({
    from: `"Kothay Khelbo" <${config.smtp_user}>`,
    to,
    subject,
    html,
    replyTo: options.replyTo,
  });
};
