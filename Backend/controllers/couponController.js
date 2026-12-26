import asyncHandler from "express-async-handler";
import Coupon from "../models/Coupon.js";
import { evaluateCoupon } from "../utils/couponHelper.js";
import cacheService from "../services/cacheService.js";

// ── Validate Coupon (Public / Authenticated) ──
export const validateCoupon = asyncHandler(async (req, res) => {
  const code = (req.body?.code || req.query?.code || "").trim();
  const subtotal = req.body?.subtotal != null ? req.body.subtotal : req.query?.subtotal;
  let items = req.body?.items || [];
  if (!items.length && req.query?.items) {
    try {
      items = JSON.parse(req.query.items);
    } catch {}
  }

  if (!code) {
    return res.status(400).json({ valid: false, message: "Coupon code is required" });
  }

  const result = await evaluateCoupon({
    code,
    user: req.user,
    subtotal: Number(subtotal) || 0,
    items,
  });

  if (!result.valid) {
    return res.status(400).json(result);
  }

  res.json(result);
});

// ── Get All Coupons (Admin or Active for users) ──
export const getCoupons = asyncHandler(async (req, res) => {
  if (req.user && (req.user.role === "admin" || req.user.role === "superadmin" || req.user.role === "ghost_admin")) {
    const { value: coupons, cacheStatus } = await cacheService.getOrSet(
      "coupons",
      "admin_all",
      async () =>
        Coupon.find()
          .populate("applicableProducts", "title name image price")
          .sort({ createdAt: -1 })
          .lean(),
      45000
    );
    res.setHeader("X-Cache", cacheStatus);
    return res.json(coupons);
  }
  const rawCoupons = await Coupon.find({
    isActive: true,
    $or: [
      { expiryDate: { $gt: new Date() } },
      { expiryDate: null },
      { expiryDate: { $exists: false } },
    ],
  })
    .populate("applicableProducts", "title name image price")
    .sort({ createdAt: -1 })
    .lean();

  // If regular customer user, filter out coupons already fully used by this user
  if (req.user) {
    const available = rawCoupons.filter((c) => {
      const userRecord = (c.usedBy || []).find(
        (u) => u.userId && u.userId.toString() === req.user._id.toString()
      );
      const userCount = userRecord ? userRecord.count : 0;
      const maxPerUser = c.maxUsesPerUser || 1;
      return userCount < maxPerUser;
    });
    return res.json(available);
  }

  res.json(rawCoupons);
});

// ── Create Coupon (Admin) ──
export const createCoupon = asyncHandler(async (req, res) => {
  const {
    code,
    discountType,
    discountValue,
    type,
    earnedBy,
    details,
    expiryDate,
    usageLimit,
    maxUsesPerUser,
    applicableType,
    applicableProducts,
  } = req.body;
  if (!code || !discountValue) {
    return res.status(400).json({ message: "Coupon code and discount value are required" });
  }
  const existing = await Coupon.findOne({ code: code.trim().toUpperCase() });
  if (existing) {
    return res.status(400).json({ message: "Coupon code already exists" });
  }

  const coupon = await Coupon.create({
    code: code.trim().toUpperCase(),
    discountType: discountType || "percentage",
    discountValue: Number(discountValue),
    type: type || "Promotional",
    earnedBy,
    details,
    expiryDate: expiryDate ? new Date(expiryDate) : undefined,
    usageLimit: usageLimit ? Number(usageLimit) : undefined,
    maxUsesPerUser: maxUsesPerUser != null ? Number(maxUsesPerUser) : 1,
    applicableType: applicableType || "all",
    applicableProducts: Array.isArray(applicableProducts) ? applicableProducts : [],
  });

  cacheService.invalidateCoupons();
  const populated = await Coupon.findById(coupon._id).populate("applicableProducts", "title name image price");
  res.status(201).json(populated || coupon);
});

// ── Delete Coupon (Admin) ──
export const deleteCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) {
    res.status(404);
    throw new Error("Coupon not found");
  }
  await coupon.deleteOne();
  cacheService.invalidateCoupons();
  res.json({ message: "Coupon deleted" });
});
