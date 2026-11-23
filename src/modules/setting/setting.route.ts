import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { settingController } from "./setting.controller";
import { settingValidation as v } from "./setting.validation";

const router = Router();

router.get("/commission", auth("ADMIN"), settingController.getCommission);
router.patch(
  "/commission",
  auth("ADMIN"),
  validateRequest({ body: v.commission }),
  settingController.setCommission,
);

export const settingRoutes = router;
