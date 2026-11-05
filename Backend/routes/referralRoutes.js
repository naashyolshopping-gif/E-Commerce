import express from "express";
import {
  applyReferralCode,
  getReferralStats,
  getAdminReferrers,
  getAdminReferrerDetail,
  generateAdminRewardCoupon,
  getReferralSettings,
  updateReferralSettings,
} from "../controllers/referralController.js";
import { protect, admin } from "../middlewares/authMiddleware.js";

const router = express.Router();

// Settings
router.get("/settings", getReferralSettings);
router.put("/settings", protect, admin, updateReferralSettings);

router.post("/apply", protect, applyReferralCode);
router.get("/stats", protect, getReferralStats);

// Admin Routes
router.get("/admin/referrers", protect, admin, getAdminReferrers);
router.get("/admin/referrer/:id", protect, admin, getAdminReferrerDetail);
router.post("/admin/generate-coupon", protect, admin, generateAdminRewardCoupon);

export default router;
