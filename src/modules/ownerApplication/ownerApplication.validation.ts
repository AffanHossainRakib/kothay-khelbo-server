import { z } from "zod";
import { email, name, phone } from "../auth/auth.validation";
import { venueValidation } from "../venue/venue.validation";

// Same rules as the web app's lib/schemas/owner-application.ts. Keep them in step.

const otpRequest = z.object({ email });

const verify = z.object({
  email,
  otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export const tradeLicenseNumber = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9/-]{4,40}$/,
    "Enter the licence number as printed (letters, digits, / or -)",
  );

// The multipart `data` part. The venue uses the same rules as POST /venues.
const submit = z.object({
  owner: z.object({ name, phone, tradeLicenseNumber }),
  venue: venueValidation.create,
});

const list = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

export type TApplicationSubmit = z.infer<typeof submit>;
export type TApplicationList = z.infer<typeof list>;

export const ownerApplicationValidation = {
  otpRequest,
  verify,
  submit,
  list,
  // Same shape as a venue decision: reason required to reject.
  decide: venueValidation.approval,
  idParams: venueValidation.idParams,
};
