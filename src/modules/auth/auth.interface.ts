import type { z } from "zod";
import type { authValidation } from "./auth.validation";

export type TRegisterPayload = z.infer<typeof authValidation.register>;
export type TVerifyEmailPayload = z.infer<typeof authValidation.verifyEmail>;
export type TLoginPayload = z.infer<typeof authValidation.login>;
export type TChangePasswordPayload = z.infer<
  typeof authValidation.changePassword
>;
export type TResetPasswordPayload = z.infer<
  typeof authValidation.resetPassword
>;

// What waits in Redis until the email is verified. The password is already hashed.
export type TPendingRegistration = {
  name: string;
  phone: string;
  passwordHash: string;
};
