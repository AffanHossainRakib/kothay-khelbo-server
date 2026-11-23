import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { statsController } from "./stats.controller";
import { statsValidation as v } from "./stats.validation";

const router = Router();

router.get(
  "/admin",
  auth("ADMIN"),
  validateRequest({ query: v.admin }),
  statsController.admin,
);
router.get(
  "/owner",
  auth("OWNER"),
  validateRequest({ query: v.owner }),
  statsController.owner,
);

export const statsRoutes = router;
