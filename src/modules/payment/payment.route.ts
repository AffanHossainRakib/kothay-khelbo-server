import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { limiters } from "../../middlewares/rateLimit";
import { validateRequest } from "../../middlewares/validateRequest";
import { paymentController } from "./payment.controller";
import { paymentValidation as v } from "./payment.validation";

const router = Router();

router.post(
  "/initiate",
  auth("PLAYER"),
  limiters.payment,
  validateRequest({ body: v.initiate }),
  paymentController.initiate,
);

// Called by SSLCommerz (no login, never rate limited). Nothing they send is
// trusted: success and IPN re-check the payment with the validation API.
router.post("/success", paymentController.success);
router.post("/fail", paymentController.fail);
router.post("/cancel", paymentController.cancel);
router.post("/ipn", paymentController.ipn);

router.get(
  "/",
  auth("ADMIN"),
  validateRequest({ query: v.adminList }),
  paymentController.listAll,
);
// Literal path before "/:tranId".
router.get(
  "/my",
  auth("PLAYER"),
  validateRequest({ query: v.myList }),
  paymentController.listMine,
);
router.get(
  "/:tranId",
  auth("PLAYER"),
  validateRequest({ params: v.tranIdParams }),
  paymentController.getByTranId,
);

export const paymentRoutes = router;
