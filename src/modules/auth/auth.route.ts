import { Router } from "express";
import { validateRequest } from "../../middlewares/validateRequest";
import { authController } from "./auth.controller";
import { authValidation } from "./auth.validation";

const router = Router();

router.post(
  "/register",
  validateRequest({ body: authValidation.register }),
  authController.register,
);
router.post(
  "/verify-email",
  validateRequest({ body: authValidation.verifyEmail }),
  authController.verifyEmail,
);
router.post(
  "/login",
  validateRequest({ body: authValidation.login }),
  authController.login,
);
router.post(
  "/refresh",
  validateRequest({ body: authValidation.refresh }),
  authController.refresh,
);
router.post(
  "/google",
  validateRequest({ body: authValidation.google }),
  authController.googleLogin,
);

router.post("/logout", authController.logout);

export const authRoutes = router;
