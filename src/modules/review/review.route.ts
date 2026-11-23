import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { reviewController } from "./review.controller";
import { reviewValidation as v } from "./review.validation";

const router = Router();

router.post(
  "/",
  auth("PLAYER"),
  validateRequest({ body: v.create }),
  reviewController.create,
);

export const reviewRoutes = router;
