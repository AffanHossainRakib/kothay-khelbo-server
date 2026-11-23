import { Router } from "express";
import { auditLogRoutes } from "../modules/auditLog/auditLog.route";
import { authRoutes } from "../modules/auth/auth.route";
import { bookingRoutes } from "../modules/booking/booking.route";
import { areaRoutes, sportRoutes } from "../modules/catalog/catalog.route";
import { contactRoutes } from "../modules/contact/contact.route";
import { fieldRoutes } from "../modules/field/field.route";
import { healthRoutes } from "../modules/health/health.route";
import { jobRoutes } from "../modules/job/job.route";
import { ownerApplicationRoutes } from "../modules/ownerApplication/ownerApplication.route";
import { paymentRoutes } from "../modules/payment/payment.route";
import { refundRoutes } from "../modules/refund/refund.route";
import { reviewRoutes } from "../modules/review/review.route";
import { settingRoutes } from "../modules/setting/setting.route";
import { blockRoutes, fieldSlotRoutes } from "../modules/slot/slot.route";
import { statsRoutes } from "../modules/stats/stats.route";
import { userRoutes } from "../modules/user/user.route";
import { venueRoutes } from "../modules/venue/venue.route";

const router = Router();

// Every module mounts here, under /api/v1.
router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/contact", contactRoutes);
router.use("/areas", areaRoutes);
router.use("/sports", sportRoutes);
router.use("/venues", venueRoutes);
router.use("/fields", fieldRoutes);
router.use("/fields", fieldSlotRoutes);
router.use("/blocks", blockRoutes);
router.use("/bookings", bookingRoutes);
router.use("/payments", paymentRoutes);
router.use("/refunds", refundRoutes);
router.use("/reviews", reviewRoutes);
router.use("/stats", statsRoutes);
router.use("/audit-logs", auditLogRoutes);
router.use("/settings", settingRoutes);
router.use("/owner-applications", ownerApplicationRoutes);
router.use("/jobs", jobRoutes);

export default router;
