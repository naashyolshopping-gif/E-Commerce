import asyncHandler from "express-async-handler";
import crypto from "crypto";
import User from "../models/User.js";
import Referral from "../models/Referral.js";
import Coupon from "../models/Coupon.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Setting from "../models/Setting.js";
import { sendNotification } from "./notificationController.js";
import { logTransaction } from "./transactionController.js";

// Helper to get referral settings
export const getStoredReferralSettings = async () => {
  const setting = await Setting.findOne({ key: "referralSettings" });
  return (
    setting?.value || {
      generalEnabled: true,
      customerDiscountType: "Percentage (%)",
      customerDiscountValue: 5,
      referrerRewardType: "Points",
      referrerRewardValue: 100, // configurable referral points per referral
      productEnabled: true,
      productCustomerDiscountType: "Percentage (%)",
      productCustomerDiscountValue: 0,
      productReferrerRewardType: "Percentage (%)",
      productReferrerRewardValue: 5,
    }
  );
};

// @desc    Get referral settings
// @route   GET /api/referrals/settings
// @access  Public
export const getReferralSettings = asyncHandler(async (req, res) => {
  const settings = await getStoredReferralSettings();
  res.json(settings);
});

// @desc    Update referral settings
// @route   PUT /api/referrals/settings
// @access  Private/Admin
export const updateReferralSettings = asyncHandler(async (req, res) => {
  const current = await getStoredReferralSettings();
  const updatedValue = {
    ...current,
    ...req.body,
  };

  const setting = await Setting.findOneAndUpdate(
    { key: "referralSettings" },
    { key: "referralSettings", value: updatedValue, group: "referrals" },
    { upsert: true, new: true }
  );

  res.json({
    message: "Referral settings updated successfully",
    settings: setting.value,
  });
});

// @desc    Apply referral code
// @route   POST /api/referrals/apply
// @access  Private
export const applyReferralCode = asyncHandler(async (req, res) => {
  const { referralCode } = req.body;
  const user = req.user;

  const settings = await getStoredReferralSettings();
  if (settings.generalEnabled === false) {
    res.status(400);
    throw new Error("Referral program is currently disabled");
  }

  if (user.referredBy) {
    res.status(400);
    throw new Error("You have already been referred");
  }

  const cleanCode = referralCode ? referralCode.trim() : "";
  if (!cleanCode) {
    res.status(400);
    throw new Error("Please provide a valid referral code");
  }

  const referrer = await User.findOne({
    $or: [
      { referralCode: cleanCode.toUpperCase() },
      { referralCode: cleanCode.toLowerCase() },
      { referralCode: { $regex: new RegExp(`^${cleanCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") } }
    ]
  });

  if (!referrer) {
    res.status(404);
    throw new Error("Referral code not found");
  }

  if (referrer._id.toString() === user._id.toString()) {
    res.status(400);
    throw new Error("You cannot refer yourself");
  }

  // Update user with referrer
  user.referredBy = referrer._id;
  await user.save();

  // Create or update a record in Referral model (type: "general")
  const rewardPoints = Number(settings.referrerRewardValue) || 100;
  try {
    await Referral.findOneAndUpdate(
      { referrer: referrer._id, referredUser: user._id, type: "general" },
      {
        referrer: referrer._id,
        referredUser: user._id,
        type: "general",
        rewardGranted: true,
        rewardAmount: rewardPoints,
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    console.error("Error creating referral record:", err);
  }

  // Increment referrer's count & points
  referrer.referralCount = (referrer.referralCount || 0) + 1;
  referrer.referralPoints = Math.round(((referrer.referralPoints || 0) + rewardPoints) * 100) / 100;
  referrer.generalReferralPoints = Math.round(((referrer.generalReferralPoints || 0) + rewardPoints) * 100) / 100;
  referrer.walletBalance = Math.round(((referrer.walletBalance || 0) + rewardPoints) * 100) / 100;
  referrer.totalReferralRewards = Math.round(((referrer.totalReferralRewards || 0) + rewardPoints) * 100) / 100;
  await referrer.save();

  // Log transaction
  await logTransaction(
    referrer._id,
    rewardPoints,
    "deposit",
    "wallet",
    "completed",
    `Referral points for inviting ${user.name || "a friend"}`,
    user._id
  );

  // Notify referrer
  await sendNotification(
    referrer._id,
    "New Referral!",
    `${user.name || "A new friend"} registered using your referral code. You earned ${rewardPoints} referral points!`,
    "referral"
  );

  res.json({ message: "Referral code applied successfully", referrer: referrer.name });
});

// @desc    Reward referrer after order delivery / completion
export const rewardReferrer = async (order) => {
  const settings = await getStoredReferralSettings();
  const buyer = await User.findById(order.user).populate("referredBy");

  // 1. General Referral Reward
  // Note: General/website referral points are already awarded once upon signup or code application.
  // Only grant here if the referral record somehow has rewardGranted === false, using referrerRewardValue
  // (NEVER customerDiscountValue, which is the buyer's discount, not the referrer's reward).
  if (settings.generalEnabled !== false && buyer && buyer.referredBy) {
    const referral = await Referral.findOne({
      referrer: buyer.referredBy._id,
      referredUser: buyer._id,
      type: "general",
    });

    if (referral && !referral.rewardGranted) {
      const isPercentReward = String(settings.referrerRewardType || "")
        .toLowerCase()
        .includes("percent");
      const rawRefVal = Number(settings.referrerRewardValue || 0);
      const rewardAmount = isPercentReward
        ? Math.round((order.totalAmount * (rawRefVal / 100)) * 100) / 100
        : Math.round(rawRefVal * 100) / 100;

      if (rewardAmount > 0) {
        buyer.referredBy.walletBalance = Math.round(((buyer.referredBy.walletBalance || 0) + rewardAmount) * 100) / 100;
        buyer.referredBy.referralPoints = Math.round(((buyer.referredBy.referralPoints || 0) + rewardAmount) * 100) / 100;
        buyer.referredBy.generalReferralPoints = Math.round(((buyer.referredBy.generalReferralPoints || 0) + rewardAmount) * 100) / 100;
        buyer.referredBy.totalReferralRewards = Math.round(((buyer.referredBy.totalReferralRewards || 0) + rewardAmount) * 100) / 100;
        await buyer.referredBy.save();

        referral.rewardGranted = true;
        referral.orderRewardGranted = true;
        referral.rewardAmount = Math.round(((referral.rewardAmount || 0) + rewardAmount) * 100) / 100;
        await referral.save();

        // Log transaction
        await logTransaction(
          buyer.referredBy._id,
          rewardAmount,
          "deposit",
          "wallet",
          "completed",
          `Referral reward from order ${order.orderNumber || order._id}`,
          order._id
        );

        // Notify referrer
        await sendNotification(
          buyer.referredBy._id,
          "Referral Reward Granted!",
          `You've received AED ${rewardAmount.toFixed(2)} reward for ${buyer.name}'s referral.`,
          "referral",
          `/account?tab=rewards`
        );
      }
    }
  }

  // 2. Product Referral Reward (per-product enabled & configured rate, idempotent per order + product + referrer)
  if (settings.productEnabled !== false && Array.isArray(order.items)) {
    for (const item of order.items) {
      if (!item.productReferrer && !item.productReferralCode) continue;

      // Enforce per-product Product Referral toggle (OFF by default)
      const prodDoc = item.productId
        ? await Product.findById(item.productId).select("productReferral").lean()
        : null;
      const prodRef = prodDoc?.productReferral;
      if (!prodRef?.enabled) continue;

      const isFixed = String(prodRef.referrerRewardType || "Percentage (%)").toLowerCase().includes("fix");
      const rewardVal = Math.max(0, Number(prodRef.referrerRewardValue) || 0);
      if (rewardVal <= 0) continue;

      let referrerUser = null;
      if (item.productReferrer) {
        referrerUser = await User.findById(item.productReferrer);
      } else if (item.productReferralCode) {
        const cleanCode = String(item.productReferralCode).trim();
        if (cleanCode) {
          const escaped = cleanCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          referrerUser = await User.findOne({
            referralCode: { $regex: new RegExp(`^${escaped}$`, "i") },
          });
        }
      }

      if (referrerUser && (!buyer || referrerUser._id.toString() !== buyer._id.toString())) {
        const itemSku = item.sku || "";
        const itemTitle = item.title || "Product";

        // Idempotency guard: prevent double-rewarding the exact same order + product/variant + referrer,
        // while allowing the SAME product to be referred & rewarded across multiple orders (or multiple variants).
        const existingReward = await Referral.findOne({
          orderId: order._id,
          productId: item.productId || null,
          referrer: referrerUser._id,
          type: "product",
          rewardGranted: true,
          $or: [
            { sku: itemSku },
            { productTitle: itemTitle },
          ],
        });
        if (existingReward) continue;

        const qty = Number(item.quantity || 1);
        const itemTotal = Number(item.price || 0) * qty;

        // Either percentage of total product price OR fixed amount per item purchased
        const productRewardPoints = isFixed
          ? Math.round((rewardVal * qty) * 100) / 100
          : Math.round(((itemTotal * rewardVal) / 100) * 100) / 100;

        if (productRewardPoints > 0) {
          // Record Referral first so wallet credits and referral stats never drift out of sync
          await Referral.create({
            referrer: referrerUser._id,
            referredUser: buyer ? buyer._id : referrerUser._id,
            type: "product",
            productId: item.productId,
            productTitle: itemTitle,
            sku: itemSku,
            orderId: order._id,
            rewardGranted: true,
            rewardAmount: productRewardPoints,
          });

          referrerUser.walletBalance = Math.round(((referrerUser.walletBalance || 0) + productRewardPoints) * 100) / 100;
          referrerUser.referralPoints = Math.round(((referrerUser.referralPoints || 0) + productRewardPoints) * 100) / 100;
          referrerUser.productReferralPoints = Math.round(((referrerUser.productReferralPoints || 0) + productRewardPoints) * 100) / 100;
          referrerUser.totalReferralRewards = Math.round(((referrerUser.totalReferralRewards || 0) + productRewardPoints) * 100) / 100;
          await referrerUser.save();

          const rewardDesc = isFixed
            ? `Product referral reward (Fixed AED ${rewardVal} x ${qty}) for ${itemTitle}`
            : `Product referral reward (${rewardVal}% of AED ${itemTotal.toFixed(2)}) for ${itemTitle}`;

          await logTransaction(
            referrerUser._id,
            productRewardPoints,
            "deposit",
            "wallet",
            "completed",
            rewardDesc,
            order._id
          );

          await sendNotification(
            referrerUser._id,
            "Product Referral Earned!",
            `You earned AED ${productRewardPoints.toFixed(2)} (${productRewardPoints} pts) from a customer purchasing ${itemTitle} through your referral link!`,
            "referral",
            `/account?tab=rewards`
          );
        }
      }
    }
  }
};

// @desc    Revoke product referral rewards when an order is cancelled
export const revokeOrderReferralRewards = async (order) => {
  try {
    if (!order || !order._id) return;
    const grantedRefs = await Referral.find({
      orderId: order._id,
      type: "product",
      rewardGranted: true,
    });
    for (const ref of grantedRefs) {
      const amount = Math.max(0, Number(ref.rewardAmount) || 0);
      if (amount > 0 && ref.referrer) {
        const referrerUser = await User.findById(ref.referrer);
        if (referrerUser) {
          referrerUser.walletBalance = Math.max(0, Math.round(((referrerUser.walletBalance || 0) - amount) * 100) / 100);
          referrerUser.referralPoints = Math.max(0, Math.round(((referrerUser.referralPoints || 0) - amount) * 100) / 100);
          referrerUser.productReferralPoints = Math.max(0, Math.round(((referrerUser.productReferralPoints || 0) - amount) * 100) / 100);
          referrerUser.totalReferralRewards = Math.max(0, Math.round(((referrerUser.totalReferralRewards || 0) - amount) * 100) / 100);
          await referrerUser.save();

          await logTransaction(
            referrerUser._id,
            amount,
            "withdrawal",
            "wallet",
            "completed",
            `Product referral reward reversed due to cancellation of order #${order.orderNumber || order._id}`,
            order._id
          );
        }
      }
      ref.rewardGranted = false;
      await ref.save();
    }
  } catch (err) {
    console.error("Error revoking product referral rewards:", err);
  }
};

// @desc    Get referral stats
// @route   GET /api/referrals/stats
// @access  Private
export const getReferralStats = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  const settings = await getStoredReferralSettings();

  if (!user.referralCode) {
    user.referralCode = crypto.randomBytes(4).toString("hex").toUpperCase();
    await User.findByIdAndUpdate(user._id, { referralCode: user.referralCode });
  }

  // 1. Fetch existing Referral documents
  let referrals = await Referral.find({ referrer: user._id })
    .populate("referredUser", "name email phone createdAt")
    .populate("productId", "title price images slug")
    .sort({ createdAt: -1 });

  // 2. Also check if any users in User collection have referredBy === user._id
  const directReferredUsers = await User.find({ referredBy: user._id }).select("name email phone createdAt");
  const existingRefereeIds = new Set(
    referrals
      .filter((r) => r.type !== "product")
      .map((r) => r.referredUser?._id?.toString() || (typeof r.referredUser === "string" ? r.referredUser : null))
      .filter(Boolean)
  );

  const defaultRewardValue = Number(settings.referrerRewardValue) || 100;

  for (const refUser of directReferredUsers) {
    if (!existingRefereeIds.has(refUser._id.toString())) {
      try {
        const createdRef = await Referral.create({
          referrer: user._id,
          referredUser: refUser._id,
          type: "general",
          rewardGranted: true,
          rewardAmount: defaultRewardValue,
        });
        referrals.unshift({
          ...createdRef.toObject(),
          referredUser: refUser,
        });
        existingRefereeIds.add(refUser._id.toString());
      } catch (e) {
        // ignore error
      }
    }
  }

  const generalRefs = referrals.filter((r) => r.type !== "product");
  const productRefs = referrals.filter((r) => r.type === "product");
  const activeProductRefs = productRefs.filter((r) => r.rewardGranted !== false);

  // Total Website Referrals = exact count of distinct accounts that used this user's
  // referral code (via profile page) or website referral link when creating their account.
  const websiteReferredAccountIds = new Set();
  for (const u of directReferredUsers) {
    if (u?._id) websiteReferredAccountIds.add(u._id.toString());
  }
  for (const r of generalRefs) {
    const refUid =
      r.referredUser?._id?.toString() ||
      (typeof r.referredUser === "string" ? r.referredUser : null);
    if (refUid) websiteReferredAccountIds.add(refUid);
  }
  const referralCount = websiteReferredAccountIds.size;

  // Calculate separate points strictly from each referral method's granted records
  const generalReferralPoints =
    Math.round(
      generalRefs
        .filter((r) => r.rewardGranted !== false)
        .reduce((sum, r) => sum + (Number(r.rewardAmount) || 0), 0) * 100
    ) / 100;
  const productReferralPoints =
    Math.round(
      activeProductRefs
        .reduce((sum, r) => sum + (Number(r.rewardAmount) || 0), 0) * 100
    ) / 100;
  const totalEarnedRewards = Math.round((generalReferralPoints + productReferralPoints) * 100) / 100;

  // Sync user breakdown fields accurately
  let updateObj = {};
  if ((user.generalReferralPoints || 0) !== generalReferralPoints) {
    updateObj.generalReferralPoints = generalReferralPoints;
  }
  if ((user.productReferralPoints || 0) !== productReferralPoints) {
    updateObj.productReferralPoints = productReferralPoints;
  }
  if ((user.totalReferralRewards || 0) !== totalEarnedRewards) {
    updateObj.totalReferralRewards = totalEarnedRewards;
  }
  if ((user.referralCount || 0) !== referralCount) {
    updateObj.referralCount = referralCount;
  }
  if (Object.keys(updateObj).length > 0) {
    await User.findByIdAndUpdate(user._id, updateObj);
  }

  // Current points balance (cleanly rounded to avoid floating-point artifacts)
  const rawBalance = Math.max(
    0,
    user.referralPoints !== undefined && user.referralPoints !== null
      ? Number(user.referralPoints) || 0
      : Number(user.walletBalance) || 0
  );
  const availableBalance = Math.round(rawBalance * 100) / 100;

  // Only include granted/active referrals (plus general referrals) in activity feed
  const visibleReferrals = referrals.filter(
    (r) => r.type !== "product" || r.rewardGranted !== false
  );

  const backendBase = (process.env.BACKEND_URL || "https://naashyol-backend.onrender.com").replace(/\/+$/, "");
  const normalizeProductImg = (img) => {
    if (!img || typeof img !== "string") return "";
    if (img.includes("localhost:5000") || img.includes("127.0.0.1:5000")) {
      return img.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5000/i, backendBase);
    }
    return img;
  };

  res.json({
    generalEnabled: settings.generalEnabled !== false,
    productEnabled: settings.productEnabled !== false,
    referrerRewardValue: Number(settings.referrerRewardValue) || 100,
    productCustomerDiscountType: settings.productCustomerDiscountType || "Percentage (%)",
    productCustomerDiscountValue: Number(settings.productCustomerDiscountValue) || 0,
    productReferrerRewardType: settings.productReferrerRewardType || "percentage",
    productReferrerRewardValue:
      settings.productReferrerRewardValue !== undefined
        ? Number(settings.productReferrerRewardValue)
        : 5,
    referralCode: user.referralCode,
    isReferred: Boolean(user.referredBy),
    referredBy: user.referredBy || null,
    referralCount,
    websiteReferralCount: referralCount,
    productReferralCount: activeProductRefs.length,
    walletBalance: availableBalance,
    referralPoints: availableBalance,
    points: availableBalance,
    totalEarnedRewards: totalEarnedRewards,
    generalReferralPoints,
    productReferralPoints,
    referrals: visibleReferrals.map((r) => ({
      _id: r._id,
      name: r.type === "product" ? `Product: ${r.productTitle || r.productId?.title || "Shared Product"}` : (r.referredUser?.name || "Friend"),
      buyerName: r.referredUser?.name || "Customer",
      email: r.referredUser?.email || (r.referredUser?.phone ? `+91 ${r.referredUser.phone}` : "—"),
      date: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "Recent",
      points: Number(r.rewardAmount ?? defaultRewardValue),
      rewardGranted: r.rewardGranted !== false,
      status: r.rewardGranted !== false ? "Rewarded" : "Pending",
      type: r.type || "general",
      productTitle: r.productTitle || r.productId?.title || "",
      productImage: normalizeProductImg(r.productId?.images?.[0] || ""),
      productId: r.productId?._id || r.productId || null,
      orderId: r.orderId || null,
    })),
  });
});

// @desc    Get all referrers for admin
// @route   GET /api/referrals/admin/referrers
// @access  Private/Admin
export const getAdminReferrers = asyncHandler(async (req, res) => {
  const users = await User.find({
    role: { $nin: ["admin", "superadmin", "vendor"] },
    email: { $not: /admin/i },
    name: { $not: /^admin/i },
  }).select(
    "name email phone role referredBy referralCode referralCount referralPoints generalReferralPoints productReferralPoints walletBalance isBlocked createdAt updatedAt"
  );

  const allReferrals = await Referral.find();
  const allCoupons = await Coupon.find();

  // Count direct referredBy links per user so general/website referrals are always accurate
  const directGeneralCounts = new Map();
  for (const u of users) {
    if (u.referredBy) {
      const refId = u.referredBy.toString();
      directGeneralCounts.set(refId, (directGeneralCounts.get(refId) || 0) + 1);
    }
  }

  const referrers = users.map((user) => {
    let code = user.referralCode;
    if (!code) {
      code = crypto.randomBytes(4).toString("hex").toUpperCase();
      User.findByIdAndUpdate(user._id, { referralCode: code }).catch(() => {});
    }

    const userIdStr = user._id.toString();
    const userReferrals = allReferrals.filter(
      (r) => r.referrer && r.referrer.toString() === userIdStr
    );
    const generalRefs = userReferrals.filter((r) => r.type !== "product");
    const productRefs = userReferrals.filter((r) => r.type === "product" && r.rewardGranted !== false);

    const generalCount = Math.max(generalRefs.length, directGeneralCounts.get(userIdStr) || 0);
    const generalConversions = Math.max(
      generalRefs.filter((r) => r.rewardGranted).length,
      directGeneralCounts.get(userIdStr) || 0
    );
    const productCount = productRefs.length;
    const productConversions = productRefs.length;

    const generalEarned =
      Math.round(
        generalRefs
          .filter((r) => r.rewardGranted !== false)
          .reduce((sum, r) => sum + (Number(r.rewardAmount) || 0), 0) * 100
      ) / 100;
    const productEarned =
      Math.round(
        productRefs
          .reduce((sum, r) => sum + (Number(r.rewardAmount) || 0), 0) * 100
      ) / 100;

    const conversions = generalConversions + productConversions;
    const earnedReward = Math.round((generalEarned + productEarned) * 100) / 100;
    const userCoupons = allCoupons.filter(
      (c) => c.earnedBy === userIdStr || c.earnedBy === user.email
    );
    const generalCoupons = userCoupons.filter((c) => c.type !== "Product Referral Reward").length;
    const productCoupons = userCoupons.filter((c) => c.type === "Product Referral Reward").length;

    const totalPoints =
      earnedReward > 0
        ? earnedReward
        : (user.referralPoints || user.walletBalance || 0);

    return {
      id: user._id,
      _id: user._id,
      name: user.name || "Referrer",
      email: user.email || "—",
      phone: user.phone || "+91 98765 43210",
      code,
      referrals: Math.max(userReferrals.length, generalCount + productCount),
      conversions: conversions || userReferrals.length,
      generalReferrals: generalCount,
      generalConversions,
      generalCoupons,
      productReferrals: productCount,
      productConversions,
      productCoupons,
      earnedCoupons: userCoupons.length,
      reward: `AED ${totalPoints.toFixed(2)}`,
      rewardNum: totalPoints,
      points: totalPoints,
      generalReferralPoints: generalEarned,
      productReferralPoints: productEarned,
      status: user.isBlocked ? "inactive" : "active",
      joinedDate: user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "Recently",
      lastActive: user.updatedAt ? new Date(user.updatedAt).toLocaleDateString() : "Recently",
      lastActiveTimestamp: user.updatedAt ? new Date(user.updatedAt).getTime() : 0,
    };
  });

  res.json(referrers);
});

// @desc    Get specific referrer detail for admin
// @route   GET /api/referrals/admin/referrer/:id
// @access  Private/Admin
export const getAdminReferrerDetail = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("Referrer not found");
  }

  const referrals = await Referral.find({ referrer: user._id })
    .populate("referredUser", "name email createdAt")
    .sort({ createdAt: -1 });

  const referralOrderIds = referrals.map((r) => r.orderId).filter(Boolean);
  const orders = referralOrderIds.length > 0
    ? await Order.find({ _id: { $in: referralOrderIds } }).sort({ createdAt: -1 })
    : [];
  const ordersById = new Map(orders.map((o) => [o._id.toString(), o]));

  const visibleReferrals = referrals.filter(
    (r) => r.type !== "product" || r.rewardGranted !== false
  );

  const referralHistory = visibleReferrals.map((r) => {
    const isProduct = r.type === "product";
    const matchedOrder = r.orderId ? ordersById.get(r.orderId.toString()) : null;
    const orderVal = matchedOrder ? Number(matchedOrder.totalAmount || 0) : null;
    const discountVal = matchedOrder
      ? Number(matchedOrder.productReferralDiscount || matchedOrder.discountAmount || 0)
      : null;
    const rewardVal = Number(r.rewardAmount || 0);

    return {
      customer: isProduct
        ? `Product: ${r.productTitle || "Product Sale"}`
        : (r.referredUser?.name || "Referred User"),
      buyerName: r.referredUser?.name || "Customer",
      email: r.referredUser?.email || "—",
      orderId: matchedOrder
        ? matchedOrder.orderNumber || `ORD-${matchedOrder._id.toString().slice(-6).toUpperCase()}`
        : isProduct
          ? "—"
          : "Website Signup",
      realOrderId: matchedOrder ? matchedOrder._id : null,
      orderValue: orderVal !== null ? `AED ${orderVal.toFixed(2)}` : "—",
      discount: discountVal !== null ? `AED ${discountVal.toFixed(2)}` : "—",
      rewardEarned: `+AED ${rewardVal.toFixed(2)}`,
      rewardEarnedNum: rewardVal,
      date: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "Recently",
      rewardStatus: r.rewardGranted ? "Rewarded" : "Pending",
      type: r.type || "general",
    };
  });

  const generalRefs = visibleReferrals.filter((r) => r.type !== "product");
  const productRefs = visibleReferrals.filter((r) => r.type === "product");
  const generalEarned =
    Math.round(
      generalRefs
        .filter((r) => r.rewardGranted !== false)
        .reduce((sum, r) => sum + (Number(r.rewardAmount) || 0), 0) * 100
    ) / 100;
  const productEarned =
    Math.round(
      productRefs
        .reduce((sum, r) => sum + (Number(r.rewardAmount) || 0), 0) * 100
    ) / 100;

  const coupons = await Coupon.find({
    $or: [{ earnedBy: user._id.toString() }, { earnedBy: user.email }],
  }).sort({ createdAt: -1 });

  const earnedCoupons = coupons.map((c) => ({
    code: c.code,
    type: c.type || "General Referral Reward",
    typeColor: c.type === "Product Referral Reward" ? "#2563eb" : "#f59e0b",
    value: c.discountType === "percentage" ? `${c.discountValue}%` : `AED ${c.discountValue}`,
    status: c.isActive ? "active" : "used",
    expires: c.expiryDate ? new Date(c.expiryDate).toLocaleDateString() : "30 days",
    usedDate: c.usedCount > 0 ? "Used" : "Not yet",
  }));

  const earnedTotal = Math.round((generalEarned + productEarned) * 100) / 100;
  const totalPoints = earnedTotal > 0 ? earnedTotal : (user.referralPoints || user.walletBalance || 0);

  res.json({
    referrer: {
      id: user._id,
      _id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone || "+91 98765 43210",
      code: user.referralCode || `REF${user._id.toString().slice(-6).toUpperCase()}`,
      referrals: visibleReferrals.length,
      generalReferrals: generalRefs.length,
      productReferrals: productRefs.length,
      conversions: visibleReferrals.filter((r) => r.rewardGranted).length,
      earnedCoupons: earnedCoupons.length,
      reward: `AED ${totalPoints.toFixed(2)}`,
      walletBalance: Number(user.walletBalance || user.referralPoints || 0),
      points: totalPoints,
      generalReferralPoints: generalEarned,
      productReferralPoints: productEarned,
      status: user.isBlocked ? "inactive" : "active",
      joinedDate: user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "Recently",
      lastActive: user.updatedAt ? new Date(user.updatedAt).toLocaleDateString() : "Recently",
    },
    referralHistory,
    earnedCoupons,
  });
});

// @desc    Generate reward coupon for referrer by admin
// @route   POST /api/referrals/admin/generate-coupon
// @access  Private/Admin
export const generateAdminRewardCoupon = asyncHandler(async (req, res) => {
  const { referrerId, couponType, valueType, value, expiry, notes } = req.body;

  const referrer = await User.findById(referrerId);
  if (!referrer) {
    res.status(404);
    throw new Error("Referrer not found");
  }

  const isPercent = valueType ? valueType.includes("Percentage") || valueType.includes("%") : true;
  const expiryDays = Number(expiry) || 30;
  const expiryDate = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);

  const couponCode = `REWARD-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  const coupon = await Coupon.create({
    code: couponCode,
    discountType: isPercent ? "percentage" : "flat",
    discountValue: Number(value) || 5,
    type: couponType || "General Referral Reward",
    earnedBy: referrer._id.toString(),
    details: notes || `Reward for ${referrer.name}`,
    expiryDate,
    usageLimit: 1,
    isActive: true,
  });

  // Notify referrer
  await sendNotification(
    referrer._id,
    "New Reward Coupon!",
    `You've received a reward coupon ${couponCode} (${coupon.discountValue}${isPercent ? "%" : " AED"} off)!`,
    "coupon"
  );

  res.status(201).json({
    message: "Coupon generated successfully",
    coupon,
  });
});
