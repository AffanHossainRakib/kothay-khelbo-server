import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { areaController, sportController } from "./catalog.controller";
import { catalogValidation } from "./catalog.validation";

// /areas and /sports: anyone can list them, only admins change them.
const makeRoutes = (controller: typeof areaController) => {
  const router = Router();
  const idParams = { params: catalogValidation.idParams };
  router.get("/", controller.list);
  router.post(
    "/",
    auth("ADMIN"),
    validateRequest({ body: catalogValidation.upsert }),
    controller.create,
  );
  router.patch(
    "/:id",
    auth("ADMIN"),
    validateRequest({ ...idParams, body: catalogValidation.upsert }),
    controller.update,
  );
  router.delete(
    "/:id",
    auth("ADMIN"),
    validateRequest(idParams),
    controller.remove,
  );
  return router;
};

export const areaRoutes = makeRoutes(areaController);
export const sportRoutes = makeRoutes(sportController);
