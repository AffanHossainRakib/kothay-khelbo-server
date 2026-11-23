import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { auditLogController } from "./auditLog.controller";
import { auditLogValidation as v } from "./auditLog.validation";

const router = Router();

router.get(
  "/",
  auth("ADMIN"),
  validateRequest({ query: v.list }),
  auditLogController.list,
);

export const auditLogRoutes = router;
