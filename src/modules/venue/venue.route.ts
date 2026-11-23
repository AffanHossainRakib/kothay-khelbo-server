import { Router } from "express";
import { MAX_VENUE_PHOTOS, photosUpload } from "../../lib/multer";
import { auth } from "../../middlewares/auth";
import { parseDataPart } from "../../middlewares/parseDataPart";
import { limiters } from "../../middlewares/rateLimit";
import { validateRequest } from "../../middlewares/validateRequest";
import { fieldController } from "../field/field.controller";
import { fieldValidation } from "../field/field.validation";
import { reviewController } from "../review/review.controller";
import { reviewValidation } from "../review/review.validation";
import { venueController } from "./venue.controller";
import { venueValidation } from "./venue.validation";

const router = Router();
const idParams = { params: venueValidation.idParams };

// Literal paths before "/:id" (otherwise "my" would be read as an id).
router.get(
  "/",
  limiters.search,
  validateRequest({ query: venueValidation.search }),
  venueController.search,
);
router.get("/my", auth("OWNER"), venueController.getMine);
router.get(
  "/my/:id",
  auth("OWNER"),
  validateRequest(idParams),
  venueController.getMineById,
);
router.get(
  "/admin",
  auth("ADMIN"),
  validateRequest({ query: venueValidation.adminList }),
  venueController.adminList,
);
router.get("/:id", validateRequest(idParams), venueController.getPublic);
// Public reviews of an approved venue, newest first.
router.get(
  "/:id/reviews",
  validateRequest({ ...idParams, query: reviewValidation.list }),
  reviewController.listForVenue,
);

router.post(
  "/",
  auth("OWNER"),
  photosUpload.array("photos", MAX_VENUE_PHOTOS),
  parseDataPart,
  validateRequest({ body: venueValidation.create }),
  venueController.create,
);
router.patch(
  "/:id",
  auth("OWNER"),
  validateRequest({ ...idParams, body: venueValidation.update }),
  venueController.update,
);
router.put(
  "/:id/photos",
  auth("OWNER"),
  validateRequest(idParams),
  photosUpload.array("photos", MAX_VENUE_PHOTOS),
  venueController.replacePhotos,
);
router.delete(
  "/:id",
  auth("OWNER"),
  validateRequest(idParams),
  venueController.remove,
);
router.patch(
  "/:id/approval",
  auth("ADMIN"),
  validateRequest({ ...idParams, body: venueValidation.approval }),
  venueController.setApproval,
);

router.post(
  "/:venueId/fields",
  auth("OWNER"),
  validateRequest({
    params: fieldValidation.venueParams,
    body: fieldValidation.create,
  }),
  fieldController.create,
);

export const venueRoutes = router;
