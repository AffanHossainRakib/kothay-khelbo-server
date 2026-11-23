import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { refundController } from "./refund.controller";
import { refundValidation as v } from "./refund.validation";

const router = Router();

router.get(
  "/",
  auth("ADMIN"),
  validateRequest({ query: v.list }),
  refundController.list,
);
router.patch(
  "/:id",
  auth("ADMIN"),
  validateRequest({ params: v.idParams, body: v.decide }),
  refundController.decide,
);

export const refundRoutes = router;
