import { Router } from "express";
import { limiters } from "../../middlewares/rateLimit";
import { validateRequest } from "../../middlewares/validateRequest";
import { contactController } from "./contact.controller";
import { contactValidation } from "./contact.validation";

const router = Router();

router.post(
  "/",
  limiters.contact,
  validateRequest({ body: contactValidation.send }),
  contactController.send,
);

export const contactRoutes = router;
