import { Router } from "express";
import { applicationUpload } from "../../lib/multer";
import { auth } from "../../middlewares/auth";
import { parseDataPart } from "../../middlewares/parseDataPart";
import { limiters } from "../../middlewares/rateLimit";
import { validateRequest } from "../../middlewares/validateRequest";
import { ownerApplicationController } from "./ownerApplication.controller";
import { ownerApplicationValidation as v } from "./ownerApplication.validation";

const router = Router();

// Public steps: email code → application token → multipart application.
router.post(
  "/otp",
  limiters.auth,
  validateRequest({ body: v.otpRequest }),
  ownerApplicationController.requestOtp,
);
router.post(
  "/verify",
  limiters.auth,
  validateRequest({ body: v.verify }),
  ownerApplicationController.verify,
);
router.post(
  "/",
  applicationUpload,
  parseDataPart,
  validateRequest({ body: v.submit }),
  ownerApplicationController.submit,
);

// Admin review.
router.get(
  "/",
  auth("ADMIN"),
  validateRequest({ query: v.list }),
  ownerApplicationController.list,
);
router.get(
  "/:id",
  auth("ADMIN"),
  validateRequest({ params: v.idParams }),
  ownerApplicationController.getById,
);
router.patch(
  "/:id",
  auth("ADMIN"),
  validateRequest({ params: v.idParams, body: v.decide }),
  ownerApplicationController.decide,
);

export const ownerApplicationRoutes = router;
