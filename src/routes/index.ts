import { Router } from "express";
import { apiHitRoutes } from "../modules/apiHit/apiHit.route";
import { healthRoutes } from "../modules/health/health.route";

const router = Router();

// Every module mounts here, under /api/v1.
router.use("/health", healthRoutes);
router.use("/hits", apiHitRoutes);

export default router;
