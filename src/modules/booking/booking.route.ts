import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { limiters } from "../../middlewares/rateLimit";
import { validateRequest } from "../../middlewares/validateRequest";
import { bookingController } from "./booking.controller";
import { bookingValidation as v } from "./booking.validation";

const router = Router();
const idParams = { params: v.idParams };

router.post(
  "/",
  auth("PLAYER"),
  limiters.booking,
  validateRequest({ body: v.create }),
  bookingController.create,
);
// Literal paths before "/:id".
router.get(
  "/my",
  auth("PLAYER"),
  validateRequest({ query: v.myList }),
  bookingController.listMine,
);
router.get(
  "/owner",
  auth("OWNER"),
  validateRequest({ query: v.ownerList }),
  bookingController.listForOwner,
);
router.get(
  "/:id",
  auth(),
  validateRequest(idParams),
  bookingController.getById,
);
router.patch(
  "/:id/status",
  auth("OWNER"),
  validateRequest({ ...idParams, body: v.ownerStatus }),
  bookingController.setOwnerStatus,
);
router.patch(
  "/:id/release",
  auth("PLAYER"),
  validateRequest(idParams),
  bookingController.release,
);
router.patch(
  "/:id/cancel",
  auth("PLAYER"),
  validateRequest({ ...idParams, body: v.cancel }),
  bookingController.cancel,
);

export const bookingRoutes = router;
