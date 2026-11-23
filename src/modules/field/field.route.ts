import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { venueValidation } from "../venue/venue.validation";
import { fieldController } from "./field.controller";
import { fieldValidation } from "./field.validation";

// POST /venues/:venueId/fields lives in venue.route.ts (it hangs off a venue).
const router = Router();
const idParams = { params: venueValidation.idParams };

router.patch(
  "/:id",
  auth("OWNER"),
  validateRequest({ ...idParams, body: fieldValidation.update }),
  fieldController.update,
);
router.delete(
  "/:id",
  auth("OWNER"),
  validateRequest(idParams),
  fieldController.remove,
);

export const fieldRoutes = router;
