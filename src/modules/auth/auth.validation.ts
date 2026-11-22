import { z } from "zod";

// Shared field rules. The web app keeps the same rules in lib/schemas/auth.ts.

// Trim and lowercase first, then check the format, so " A@X.com " becomes "a@x.com".
export const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Invalid email"));

// bcrypt ignores everything after 72 bytes, so longer passwords would be silently cut.
export const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters")
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/\d/, "Password must contain a digit");

export const phone = z
  .string()
  .trim()
  .regex(/^01[3-9]\d{8}$/, "Enter a valid Bangladeshi mobile number");

export const name = z.string().trim().min(2).max(60);

const otp = z.string().regex(/^\d{6}$/, "OTP must be 6 digits");

const register = z.object({ name, email, password, phone });

const verifyEmail = z.object({ email, otp });

// No strength rules on login: it only has to match what was saved.
const login = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

// Optional here: the refresh token may also come in the Authorization header
// or the refreshToken cookie (see utils/getToken.ts). The body may be empty.
const refresh = z
  .object({ refreshToken: z.string().min(1).optional() })
  .optional();

const google = z.object({ idToken: z.string().min(1) });

// The current password only has to match; the new one must follow the rules
// and actually be new.
const changePassword = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: password,
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    path: ["newPassword"],
    message: "New password must be different from the current one",
  });

const forgotPassword = z.object({ email });

const resetPassword = z.object({ email, otp, newPassword: password });

const setPassword = z.object({ newPassword: password });

export const authValidation = {
  register,
  verifyEmail,
  login,
  refresh,
  google,
  changePassword,
  forgotPassword,
  resetPassword,
  setPassword,
};
