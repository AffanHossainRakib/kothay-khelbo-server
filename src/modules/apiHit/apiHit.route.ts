import { Router } from "express";
import { apiHitController } from "./apiHit.controller";

const router = Router();

router.get("/", apiHitController.getHitCount);
router.post("/", apiHitController.createHit);

export const apiHitRoutes = router;
