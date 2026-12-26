import asyncHandler from "express-async-handler";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import Vendor from "../models/Vendor.js";
import Referral from "../models/Referral.js";
import Coupon from "../models/Coupon.js";
import Inventory from "../models/Inventory.js";
import VendorPayment from "../models/VendorPayment.js";
import { computeItemValuation, computeInventorySummary } from "../services/valuationService.js";
import { toFils, fromFils, isValidPaymentTransaction } from "../services/vendorFinancialService.js";
import cacheService, { CACHE_TTLS } from "../services/cacheService.js";

// @desc    Get admin dashboard stats
// @route   GET /api/dashboard/admin
// @access  Private/Admin
export const getAdminStats = asyncHandler(async (req, res) => {
  const cached = await cacheService.getAsync("dashboard", "admin_stats");
  if (cached.hit) {
    res.setHeader("X-Cache", `HIT-${cached.layer.toUpperCase()}`);
    return res.json(cached.value);
  }

  // Run all independent dashboard queries in parallel for minimal latency
  const [
    orderCount,
    productCount,
    userCount,
    vendorCount,
    pendingVendorCount,
    totalRevenue,
    referralCount,
    referralRevenue,
    activeCoupons,
    monthlyRevenue,
    monthlyOrders,
    referralStats,
    recentOrders,
    topVendors,
    customerUsers,
    allReferralDocs,
    allInvDocs,
    allValidVendorPayments,
  ] = await Promise.all([
    Order.countDocuments(),
    Product.countDocuments(),
    User.countDocuments({ role: "user" }),
    Vendor.countDocuments({ approvalStatus: "approved" }),
    Vendor.countDocuments({ approvalStatus: "pending" }),
    Order.aggregate([
      { $match: { paymentStatus: "paid" } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } },
    ]),
    Referral.countDocuments(),
    Referral.aggregate([
      { $match: { rewardGranted: true } },
      { $group: { _id: null, total: { $sum: "$rewardAmount" } } },
    ]),
    Coupon.countDocuments({ isActive: true }),
    Order.aggregate([
      { $match: { paymentStatus: "paid" } },
      { $group: { _id: { $month: "$createdAt" }, total: { $sum: "$totalAmount" } } },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $group: { _id: { $month: "$createdAt" }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Referral.aggregate([
      {
        $group: {
          _id: { $month: "$createdAt" },
          totalReferrals: { $sum: 1 },
          conversions: { $sum: { $cond: ["$rewardGranted", 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.find()
      .sort("-createdAt")
      .limit(5)
      .populate("user", "name email")
      .lean(),
    Vendor.find()
      .sort({ totalRevenue: -1 })
      .limit(5)
      .select("storeName email totalRevenue")
      .lean(),
    User.find({ role: { $nin: ["admin", "superadmin", "vendor"] } })
      .select("name email referralCode referralCount referralPoints createdAt")
      .lean(),
    Referral.find().select("referrer rewardGranted").lean(),
    Inventory.find()
      .populate("product", "title variants price purchasedStock soldCount warehouse")
      .lean(),
    VendorPayment.find({
      status: { $nin: ["Cancelled", "Reversed", "Failed"] },
      isReversal: { $ne: true },
    })
      .select("amount status isReversal")
      .lean(),
  ]);

  // O(U + R) referral lookup map instead of nested O(U * R) filter
  const refsByUserId = new Map();
  for (const r of allReferralDocs) {
    if (!r.referrer) continue;
    const key = String(r.referrer);
    let bucket = refsByUserId.get(key);
    if (!bucket) {
      bucket = { total: 0, conversions: 0 };
      refsByUserId.set(key, bucket);
    }
    bucket.total += 1;
    if (r.rewardGranted !== false) bucket.conversions += 1;
  }

  const userReferralStats = customerUsers.map((u) => {
    const bucket = refsByUserId.get(String(u._id)) || { total: 0, conversions: 0 };
    const refCount = Math.max(bucket.total, u.referralCount || 0);
    const conversions = bucket.conversions || (refCount > 0 ? refCount : 0);
    const rate = refCount > 0 ? (conversions / refCount) * 100 : 0;
    const name = u.name || u.email || "Customer";

    return {
      _id: u._id,
      name,
      referrerName: name,
      email: u.email || "",
      referrals: refCount,
      conversions,
      rate: Math.min(100, Math.round(rate * 10) / 10),
    };
  });

  const leaderboard = userReferralStats
    .filter((u) => u.referrals > 0)
    .sort((a, b) => b.referrals - a.referrals || b.conversions - a.conversions)
    .slice(0, 5);

  const enrichedInvForSummary = allInvDocs.map((inv) => ({
    ...inv,
    valuation: computeItemValuation(inv, inv.product),
  }));
  const inventorySummary = computeInventorySummary(enrichedInvForSummary);
  const totalVendorPaidFils = allValidVendorPayments
    .filter(isValidPaymentTransaction)
    .reduce((sum, p) => sum + toFils(p.amount), 0);

  // ================= RESPONSE =================
  const payload = {
    stats: {
      orders: orderCount,
      products: productCount,
      customers: userCount,
      vendors: vendorCount,
      pendingApprovals: pendingVendorCount,
      revenue: totalRevenue[0]?.total || 0,
      referrals: referralCount,
      referralRevenue: referralRevenue[0]?.total || 0,
      activeCoupons,
      inventoryValuation: inventorySummary.totalSellingValuation,
      inventoryPurchaseCostValuation: inventorySummary.totalPurchaseCostValuation,
      inventoryTotalUnits: inventorySummary.totalUnits,
      totalVendorPaid: fromFils(totalVendorPaidFils),
    },
    inventorySummary,

    charts: {
      revenue: monthlyRevenue,
      orders: monthlyOrders,
      referrals: referralStats,
    },

    recentOrders,
    topVendors,
    leaderboard,
  };

  await cacheService.setAsync("dashboard", "admin_stats", payload, CACHE_TTLS.dashboard);
  res.setHeader("X-Cache", "MISS");
  res.json(payload);
});

// @desc    Get vendor dashboard stats
// @route   GET /api/dashboard/vendor
// @access  Private/Vendor
export const getVendorStats = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ owner: req.user._id });

  if (!vendor) {
    res.status(404);
    throw new Error("Vendor not found");
  }

  const [productCount, pendingOrders] = await Promise.all([
    Product.countDocuments({ "variants.currentVendor": vendor._id }),

    Order.countDocuments({
      "items.vendorId": vendor._id,
      orderStatus: "pending",
    }),
  ]);

  res.json({
    stats: {
      myProducts: productCount,
      pendingOrders,
      revenue: vendor.totalRevenue,
    },
  });
});