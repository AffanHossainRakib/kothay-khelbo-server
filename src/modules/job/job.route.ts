import { type NextFunction, type Request, Router } from "express";
import httpStatus from "http-status";
import config from "../../config";
import { AppError } from "../../errors/AppError";
import { safeEqual } from "../../utils/clientKey";
import { jobController } from "./job.controller";

const router = Router();

// Vercel Cron sends "Authorization: Bearer <CRON_SECRET>". Nobody else may run jobs.
const cronOnly = (req: Request, _res: unknown, next: NextFunction) => {
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  if (!config.cron_secret || !safeEqual(token, config.cron_secret)) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Missing or wrong cron secret");
  }
  next();
};

router.get("/sweep", cronOnly, jobController.sweep);

export const jobRoutes = router;
