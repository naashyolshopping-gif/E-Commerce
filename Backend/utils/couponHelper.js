import mongoose from "mongoose";
import Coupon from "../models/Coupon.js";
import Product from "../models/Product.js";

/**
 * Universal Coupon Evaluator:
 * Supports global store coupons (Coupon collection) and product-specific referral coupon rules (Product.referralCoupons).
 * Accurately restricts discount to eligible product, category, or subcategory items in the cart.
 */
export async function evaluateCoupon({
  code,
  user,
  subtotal = 0,
  items = [],
}) {
  if (!code || typeof code !== "string" || !code.trim()) {
    return { valid: false, message: "Coupon code is required" };
  }
  const cleanCode = code.trim().toUpperCase();

  // 1. Try global Coupon collection
  let coupon = await Coupon.findOne({ code: cleanCode, isActive: true }).populate(
    "applicableProducts",
    "title name price category subCategory images"
  );
  let matchedProduct = null;
  let rule = null;
  let isProductRule = false;

  // 2. If not found in Coupon collection, check Product.referralCoupons
  if (!coupon) {
    matchedProduct = await Product.findOne({
      "referralCoupons.code": cleanCode,
      "referralCoupons.status": "Active",
    });
    if (matchedProduct) {
      rule = (matchedProduct.referralCoupons || []).find(
        (r) => r.code === cleanCode && r.status === "Active"
      );
      if (rule) {
        isProductRule = true;
        coupon = {
          _id: rule._id,
          code: rule.code,
          discountType: rule.discountType || "flat",
          discountValue: Number(rule.discountValue || 0),
          applicableType: "products",
          applicableProducts: [matchedProduct],
          productTitle: matchedProduct.title || matchedProduct.name,
          usageLimit: rule.total || rule.usageLimit,
          usedCount: rule.used || 0,
          maxUsesPerUser: rule.perCustomerLimit || rule.usagePerCustomer || 1,
          usedBy: rule.usedBy || [],
          expiryDate: rule.expiry,
          isProductRule: true,
          productId: matchedProduct._id,
        };
      }
    }
  }

  if (!coupon) {
    return { valid: false, message: "Invalid or expired coupon" };
  }

  // Check expiry
  if (coupon.expiryDate && new Date(coupon.expiryDate) < new Date()) {
    return { valid: false, message: "Coupon has expired" };
  }

  // Check total usage
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, message: "Coupon total usage limit reached" };
  }

  // Check user usage
  const userId = user?._id || user?.id;
  if (userId) {
    const userRecord = (coupon.usedBy || []).find(
      (u) => u.userId && u.userId.toString() === userId.toString()
    );
    const userCount = userRecord ? userRecord.count : 0;
    const maxPerUser = coupon.maxUsesPerUser || 1;
    if (userCount >= maxPerUser) {
      return {
        valid: false,
        message: `You have already used this coupon the maximum allowed times (${maxPerUser} use${maxPerUser > 1 ? "s" : ""}).`,
      };
    }
  }

  // Enrich cart items if needed with product category/subcategory from DB
  const rawItems = Array.isArray(items) ? items : [];
  let enrichedItems = rawItems;
  if (rawItems.length > 0) {
    const pids = rawItems
      .map((it) => it.productId || it.id || it.product?._id || it.product)
      .filter((id) => id && mongoose.Types.ObjectId.isValid(String(id)));
    if (pids.length > 0) {
      const dbProds = await Product.find({ _id: { $in: pids } })
        .select("title name category subCategory price")
        .lean();
      const prodMap = new Map();
      dbProds.forEach((p) => prodMap.set(p._id.toString(), p));

      enrichedItems = rawItems.map((it) => {
        const pid = (it.productId || it.id || it.product?._id || it.product || "").toString();
        const dbP = prodMap.get(pid);
        return {
          ...it,
          productId: pid,
          price: Number(it.price != null ? it.price : dbP?.price || 0),
          quantity: Number(it.quantity || 1),
          title: it.name || it.title || dbP?.title || dbP?.name || "Product",
          category: it.category || dbP?.category || "",
          subCategory: it.subCategory || it.subcategory || dbP?.subCategory || "",
        };
      });
    }
  }

  // Scope & Discount calculation
  let eligibleSubtotal = 0;
  let couponType = "Store-wide Discount";
  let targetName = "All Products";
  let scopeDescription = "Valid on all products in your cart";

  if (coupon.applicableType === "products") {
    const allowedIds = (coupon.applicableProducts || []).map((p) => (p._id || p).toString());
    const matching = enrichedItems.filter((it) =>
      allowedIds.includes((it.productId || "").toString())
    );

    const prodName =
      coupon.productTitle ||
      coupon.applicableProducts?.[0]?.title ||
      coupon.applicableProducts?.[0]?.name ||
      "Selected Product";

    couponType = isProductRule ? "Referral Discount" : "Specific Product Discount";
    targetName = prodName;

    if (enrichedItems.length > 0 && matching.length === 0) {
      return {
        valid: false,
        message: `Coupon "${coupon.code}" is valid only for "${prodName}", which is not in your cart.`,
        applicableType: "products",
        targetName: prodName,
        couponType,
      };
    }

    if (matching.length > 0) {
      eligibleSubtotal = matching.reduce((sum, it) => sum + it.price * it.quantity, 0);
      scopeDescription = `Applied specifically to: ${prodName}`;
    } else {
      eligibleSubtotal = Math.max(0, Number(subtotal) || 0);
      scopeDescription = `Applied to: ${prodName}`;
    }
  } else if (coupon.applicableType === "category") {
    const catTarget = (coupon.applicableCategory || "").toLowerCase().trim();
    const matching = enrichedItems.filter((it) => {
      const cName = (it.category?.name || it.category || "").toString().toLowerCase().trim();
      return cName === catTarget;
    });

    couponType = "Category-Specific Discount";
    targetName = coupon.applicableCategory || "Category";

    if (enrichedItems.length > 0 && matching.length === 0) {
      return {
        valid: false,
        message: `Coupon "${coupon.code}" is valid only for category "${coupon.applicableCategory}", which is not in your cart.`,
        applicableType: "category",
        targetName: coupon.applicableCategory,
        couponType,
      };
    }

    if (matching.length > 0) {
      eligibleSubtotal = matching.reduce((sum, it) => sum + it.price * it.quantity, 0);
      scopeDescription = `Applied specifically to category: ${coupon.applicableCategory}`;
    } else {
      eligibleSubtotal = Math.max(0, Number(subtotal) || 0);
      scopeDescription = `Applied to category: ${coupon.applicableCategory}`;
    }
  } else if (coupon.applicableType === "subcategory") {
    const subTarget = (coupon.applicableSubcategory || "").toLowerCase().trim();
    const matching = enrichedItems.filter((it) => {
      const sName = (it.subCategory || it.subcategory || "").toString().toLowerCase().trim();
      return sName === subTarget;
    });

    couponType = "Subcategory-Specific Discount";
    targetName = coupon.applicableSubcategory || "Subcategory";

    if (enrichedItems.length > 0 && matching.length === 0) {
      return {
        valid: false,
        message: `Coupon "${coupon.code}" is valid only for subcategory "${coupon.applicableSubcategory}", which is not in your cart.`,
        applicableType: "subcategory",
        targetName: coupon.applicableSubcategory,
        couponType,
      };
    }

    if (matching.length > 0) {
      eligibleSubtotal = matching.reduce((sum, it) => sum + it.price * it.quantity, 0);
      scopeDescription = `Applied specifically to subcategory: ${coupon.applicableSubcategory}`;
    } else {
      eligibleSubtotal = Math.max(0, Number(subtotal) || 0);
      scopeDescription = `Applied to subcategory: ${coupon.applicableSubcategory}`;
    }
  } else {
    // Store-wide (all products)
    eligibleSubtotal =
      enrichedItems.length > 0
        ? enrichedItems.reduce((sum, it) => sum + it.price * it.quantity, 0)
        : Math.max(0, Number(subtotal) || 0);
    couponType = String(coupon.type || "").toLowerCase().includes("referral")
      ? "Referral Discount"
      : "Store-wide Discount";
    targetName = "Entire Store";
    scopeDescription = "Applied to all products in your cart";
  }

  // Calculate discount amount
  let discountAmount = 0;
  if (coupon.discountType === "percentage") {
    discountAmount = (eligibleSubtotal * (coupon.discountValue || 0)) / 100;
  } else {
    discountAmount = Math.min(coupon.discountValue || 0, eligibleSubtotal);
  }
  discountAmount = Math.min(discountAmount, eligibleSubtotal);

  const cartSubtotal =
    enrichedItems.length > 0
      ? enrichedItems.reduce((sum, it) => sum + it.price * it.quantity, 0)
      : Math.max(0, Number(subtotal) || 0);

  return {
    valid: true,
    code: coupon.code,
    discountAmount: Math.round(discountAmount * 100) / 100,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    finalAmount: Math.max(0, Math.round((cartSubtotal - discountAmount) * 100) / 100),
    applicableType: coupon.applicableType,
    targetName,
    couponType,
    description: scopeDescription,
    usageLimit: coupon.usageLimit,
    usedCount: coupon.usedCount,
    maxUsesPerUser: coupon.maxUsesPerUser,
    isProductRule,
    matchedProduct,
    couponDoc: isProductRule ? null : coupon,
    rule,
  };
}
