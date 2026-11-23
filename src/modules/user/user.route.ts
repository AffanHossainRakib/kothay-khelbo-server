import { Router } from "express";
import { imageUpload } from "../../lib/multer";
import { auth, authAllowTempPassword } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { userController } from "./user.controller";
import { userValidation } from "./user.validation";

const router = Router();

// Allowed with a temporary password, so the web app can still tell who is logged in.
router.get("/me", authAllowTempPassword(), userController.getMe);

// JSON (name/phone) or multipart (optional "photo" file + fields). Multer runs
// before validation because it is what fills req.body for multipart requests.
router.patch(
  "/me",
  auth(),
  imageUpload.single("photo"),
  validateRequest({ body: userValidation.updateMe }),
  userController.updateMe,
);

router.post(
  "/admins",
  auth("ADMIN"),
  validateRequest({ body: userValidation.createAdmin }),
  userController.createAdmin,
);

// ---- Admin user management. Literal paths ("/me", "/admins") come first.
const idParams = { params: userValidation.idParams };
router.get(
  "/",
  auth("ADMIN"),
  validateRequest({ query: userValidation.list }),
  userController.list,
);
router.get(
  "/:id",
  auth("ADMIN"),
  validateRequest(idParams),
  userController.getById,
);
router.patch(
  "/:id/status",
  auth("ADMIN"),
  validateRequest({ ...idParams, body: userValidation.setStatus }),
  userController.setStatus,
);
router.patch(
  "/:id/role",
  auth("ADMIN"),
  validateRequest({ ...idParams, body: userValidation.setRole }),
  userController.setRole,
);

export const userRoutes = router;
