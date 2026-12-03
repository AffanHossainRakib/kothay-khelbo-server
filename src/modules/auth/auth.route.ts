import { Router } from "express";
import { auth, authAllowTempPassword } from "../../middlewares/auth";
import { limiters } from "../../middlewares/rateLimit";
import { validateRequest } from "../../middlewares/validateRequest";
import { authController } from "./auth.controller";
import { authValidation } from "./auth.validation";

const router = Router();

router.post(
  "/register",
  limiters.auth,
  validateRequest({ body: authValidation.register }),
  authController.register,
);
router.post(
  "/verify-email",
  limiters.auth,
  validateRequest({ body: authValidation.verifyEmail }),
  authController.verifyEmail,
);
router.post(
  "/login",
  limiters.login,
  validateRequest({ body: authValidation.login }),
  authController.login,
);
router.post(
  "/refresh",
  limiters.refresh,
  validateRequest({ body: authValidation.refresh }),
  authController.refresh,
);
router.post(
  "/google",
  limiters.login,
  validateRequest({ body: authValidation.google }),
  authController.googleLogin,
);

router.post("/logout", authController.logout);

// Allowed while a temporary password is active: it's the way out of that state.
router.patch(
  "/change-password",
  authAllowTempPassword(),
  validateRequest({ body: authValidation.changePassword }),
  authController.changePassword,
);
router.post(
  "/set-password",
  auth("PLAYER"),
  validateRequest({ body: authValidation.setPassword }),
  authController.setPassword,
);
router.post(
  "/forgot-password",
  limiters.auth,
  validateRequest({ body: authValidation.forgotPassword }),
  authController.forgotPassword,
);
router.post(
  "/reset-password",
  limiters.auth,
  validateRequest({ body: authValidation.resetPassword }),
  authController.resetPassword,
);

export const authRoutes = router;
