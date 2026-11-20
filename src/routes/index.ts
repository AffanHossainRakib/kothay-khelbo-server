import { Router } from "express";
import { apiHitRoutes } from "../modules/apiHit/apiHit.route";
import { authRoutes } from "../modules/auth/auth.route";
import { healthRoutes } from "../modules/health/health.route";
import { userRoutes } from "../modules/user/user.route";

const router = Router();

// Every module mounts here, under /api/v1.
router.use("/health", healthRoutes);
router.use("/hits", apiHitRoutes);
router.use("/auth", authRoutes);
router.use("/users", userRoutes);

export default router;
