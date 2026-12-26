import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import crypto from "crypto";
import Order from "../models/Order.js";
import Cart from "../models/Cart.js";
import Product from "../models/Product.js";
import Coupon from "../models/Coupon.js";
import User from "../models/User.js";
import Inventory from "../models/Inventory.js";
import Return from "../models/Return.js";
import Shipment from "../models/Shipment.js";
import Warehouse from "../models/Warehouse.js";
import { calculateStatus } from "./inventoryController.js";
import {
  deductOrderVariantStockAtomic,
  rollbackOrderVariantStock,
  restoreVariantAndInventoryStock,
} from "../services/stockService.js";
import { rewardReferrer, revokeOrderReferralRewards, getStoredReferralSettings } from "./referralController.js";
import { sendNotification } from "./notificationController.js";
import { logTransaction } from "./transactionController.js";
import Setting from "../models/Setting.js";
import { sendOrderConfirmation } from "../utils/whatsappService.js";
import { evaluateCoupon } from "../utils/couponHelper.js";
import { emitToAdmin } from "../utils/socket.js";
import {
  notifyOrderCreated,
  notifyOrderStatusChanged,
  notifyOrderCancelled,
  notifyInventoryUpdated,
} from "../services/realtimeService.js";
import { enqueueShipmentBookingForOrder } from "../modules/shipping/skynet/queue/shipmentQueue.js";
import cacheService from "../services/cacheService.js";
import { cancelShipmentsForOrder } from "../modules/shipping/skynet/services/shipment.service.js";
import {
  resolveIsoCountryCode,
  normalizeUaeEmirate,
  UAE_COUNTRY_CODE,
  UAE_COUNTRY_NAME,
  UAE_ONLY_ERROR_MESSAGE,
} from "../modules/shipping/skynet/utils/validation.js";
import { resolveCheckoutShipping } from "../services/checkoutShippingService.js";
import Address from "../models/Address.js";

const deductInventoryStock = async (product, sku, qty, reason = "Product sale (Order placed)") => {
  try {
    const orConditions = [
      ...(product.inventory ? [{ _id: product.inventory }] : []),
      { product: product._id },
      ...(sku ? [{ sku }] : []),
      { title: product.title },
    ];
    const inv = await Inventory.findOne({ $or: orConditions });
    if (inv) {
      const freshProduct = await Product.findById(product._id);
      if (freshProduct && Array.isArray(freshProduct.variants) && freshProduct.variants.length > 0) {
        const remainingTotal = freshProduct.variants.reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0);
        inv.currentStock = remainingTotal;
      } else {
        inv.currentStock = Math.max(0, (inv.currentStock || 0) - qty);
      }
      inv.status = calculateStatus(inv.currentStock, inv.reorderPoint);
      inv.movements.unshift({
        type: "out",
        units: qty,
        reason,
        by: "System",
        date: new Date(),
      });
      await inv.save();

      // Deduct warehouse stock (Item 16)
      if (inv.warehouse) {
        try {
          await Warehouse.findOneAndUpdate(
            { $or: [{ name: inv.warehouse }, { code: inv.warehouse }] },
            { $inc: { currentOccupancy: -qty } }
          );
        } catch (whErr) {
          console.error("Failed to deduct warehouse occupancy on order:", whErr);
        }
      }
    }
  } catch (err) {
    console.error("Error deducting inventory stock:", err);
  }
};

const restoreInventoryStock = async (product, sku, qty, reason = "Stock restored") => {
  try {
    const orConditions = [
      ...(product.inventory ? [{ _id: product.inventory }] : []),
      { product: product._id },
      ...(sku ? [{ sku }] : []),
      { title: product.title },
    ];
    const inv = await Inventory.findOne({ $or: orConditions });
    if (inv) {
      inv.currentStock = (inv.currentStock || 0) + qty;
      inv.status = calculateStatus(inv.currentStock, inv.reorderPoint);
      inv.movements.unshift({
        type: "in",
        units: qty,
        reason,
        by: "System",
        date: new Date(),
      });
      await inv.save();

      // Restore warehouse stock (Item 16)
      if (inv.warehouse) {
        try {
          await Warehouse.findOneAndUpdate(
            { $or: [{ name: inv.warehouse }, { code: inv.warehouse }] },
            { $inc: { currentOccupancy: qty } }
          );
        } catch (whErr) {
          console.error("Failed to restore warehouse occupancy:", whErr);
        }
      }
    }
  } catch (err) {
    console.error("Error restoring inventory stock:", err);
  }
};

// Return referral points spent on an order back to the user's account.
// Safe to call multiple times: the `pointsRefunded` flag is claimed atomically
// so points are only ever credited once per order.
export const refundReferralPoints = async (order) => {
  try {
    const points = Math.max(0, Number(order.pointsUsed || order.referralDiscount || 0));
    if (points <= 0) return 0;

    const orderId = order._id;
    // Atomically mark pointsRefunded = true so we never refund twice
    const claimed = await Order.findOneAndUpdate(
      { _id: orderId, pointsRefunded: { $ne: true } },
      { $set: { pointsRefunded: true } },
      { new: true }
    );
    if (!claimed) {
      return 0;
    }

    const userId = order.user?._id || order.user;
    if (userId) {
      await User.findByIdAndUpdate(userId, {
        $inc: { referralPoints: points, walletBalance: points },
      });
    }
    order.pointsRefunded = true;

    try {
      await sendNotification(
        userId,
        "Referral Points Refunded",
        `${points} referral points from cancelled order ${order.orderNumber || ""} have been returned to your account.`,
        "order",
        "/account"
      );
    } catch (notifErr) {
      console.error("Failed to send points refund notification:", notifErr);
    }

    return points;
  } catch (err) {
    console.error("Error refunding referral points:", err);
    return 0;
  }
};

export const createOrder = asyncHandler(async (req, res) => {
  const { addressId, address, couponCode, useReferralPoints, paymentMethod = "card", paymentStatus, paymentId } = req.body;
  const codEnabledSetting = await Setting.findOne({ key: "codOn" }).lean();
  const codChargeSetting = await Setting.findOne({ key: "codCharge" }).lean();
  const codEnabled = codEnabledSetting?.value !== false;
  if (paymentMethod === "cod" && !codEnabled) {
    res.status(400);
    throw new Error("Cash on Delivery is currently unavailable");
  }
  const configuredCodCharge = Math.max(0, Number(codChargeSetting?.value) || 0);
  const hasGlobalCodCharge = Boolean(codChargeSetting);
  let shippingAddress = address;
  if (addressId && !address) {
    const Address = (await import("../models/Address.js")).default;
    const saved = await Address.findOne({ _id: addressId, user: req.user._id });
    if (!saved) {
      res.status(400);
      throw new Error("Address not found");
    }
    shippingAddress = {
      fullName: saved.fullName,
      phone: saved.phone,
      street: saved.street,
      city: saved.city,
      state: saved.state,
      pincode: saved.pincode,
      country: saved.country || "",
      countryCode: saved.countryCode || "",
    };
  }
  if (!shippingAddress?.fullName || !shippingAddress?.phone || !shippingAddress?.street || !shippingAddress?.city || !shippingAddress?.state) {
    res.status(400);
    throw new Error("Valid UAE shipping address is required");
  }
  const hasExplicitOrderCountry = Boolean(
    String(shippingAddress.countryCode || "").trim() || String(shippingAddress.country || "").trim()
  );
  const resolvedOrderCountryCode = hasExplicitOrderCountry
    ? resolveIsoCountryCode(shippingAddress.countryCode, shippingAddress.country)
    : UAE_COUNTRY_CODE;
  if (resolvedOrderCountryCode !== UAE_COUNTRY_CODE) {
    res.status(400);
    throw new Error(UAE_ONLY_ERROR_MESSAGE);
  }
  const normalizedEmirate = normalizeUaeEmirate(shippingAddress.state) || normalizeUaeEmirate(shippingAddress.city);
  if (!normalizedEmirate) {
    res.status(400);
    throw new Error(
      "Please select a valid UAE Emirate (Dubai, Abu Dhabi, Sharjah, Ajman, Ras Al Khaimah, Fujairah, Umm Al Quwain, or Al Ain). Delivery is available within the UAE only."
    );
  }
  shippingAddress = {
    ...shippingAddress,
    state: normalizedEmirate,
    pincode: String(shippingAddress.pincode || "00000").trim() || "00000",
    country: UAE_COUNTRY_NAME,
    countryCode: UAE_COUNTRY_CODE,
  };

  const cart = await Cart.findOne({ user: req.user._id }).populate("items.product");
  if (!cart || !cart.items.length) {
    res.status(400);
    throw new Error("Cart is empty");
  }

  const taxRateSetting = await Setting.findOne({ key: "taxRate" }).lean();
  const taxRate = taxRateSetting ? Math.max(0, Number(taxRateSetting.value) || 0) : 0;

  const items = [];
  const stockDeductions = [];
  const productById = new Map();
  let itemsSubtotal = 0;
  let itemCodChargeSum = 0;
  for (const line of cart.items) {
    if (!line.product) continue;
    const product = await Product.findById(line.product._id);
    if (!product || !product.isActive) continue;
    productById.set(product._id.toString(), product);

    const variant = (line.variantId && product.variants.id(line.variantId)) ||
      product.variants.find((v) => v.sku === line.sku) ||
      product.variants[0];
    if (!variant || variant.isActive === false) continue;

    const qty = Math.min(line.quantity, variant.currentStock);
    if (qty < 1) continue;

    const price = variant.sellingPrice;
    const itemDeliveryCharge = paymentMethod === "cod" && !hasGlobalCodCharge
      ? (Number(product.deliveryCharge) || 0) * qty
      : 0;

    const isProductRefEnabled = Boolean(product.productReferral?.enabled);
    const refCode = isProductRefEnabled
      ? (line.productReferralCode || (req.body.productReferrals && req.body.productReferrals[product._id.toString()]) || req.body.productReferralCode || null)
      : null;
    const cleanRefCode = refCode && typeof refCode === "string" && refCode.trim() ? refCode.trim() : null;
    let productReferrerId = null;
    if (isProductRefEnabled && cleanRefCode) {
      const escapedCode = cleanRefCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const refUser = await User.findOne({
        referralCode: { $regex: new RegExp(`^${escapedCode}$`, "i") },
      }).select("_id");
      if (refUser && refUser._id.toString() !== req.user._id.toString()) {
        productReferrerId = refUser._id;
      }
    }

    const itemWeight = variant.weight != null ? Number(variant.weight) : (product.weight != null ? Number(product.weight) : null);
    const itemWeightUnit = product.weightUnit || "kg";
    const itemDimensions = product.dimensions || { length: null, width: null, height: null, unit: "cm" };
    const itemFragile = Boolean(product.fragile);
    const itemPackageSize = product.packageSize || product.size || "";

    items.push({
      productReferrer: productReferrerId,
      productReferralCode: productReferrerId && cleanRefCode ? cleanRefCode.toUpperCase() : null,
      productId: product._id,
      variantId: variant._id,
      sku: line.sku,
      title: `${product.title} (${line.sku})`,
      image: variant.image || product.images?.[0] || null,
      price,
      quantity: qty,
      deliveryCharge: itemDeliveryCharge,
      vendorId: variant.currentVendor,
      attributes: (line.attributes && line.attributes.length > 0) ? line.attributes : (variant.attributes || []),
      deliveryMeta: {
        weight: itemWeight,
        weightUnit: itemWeightUnit,
        dimensions: itemDimensions,
        fragile: itemFragile,
        packageSize: itemPackageSize,
        hsCode: product.hsCode || "",
        countryOfOrigin: product.countryOfOrigin || "",
      },
    });
    itemsSubtotal += price * qty;
    itemCodChargeSum += itemDeliveryCharge;

    stockDeductions.push({
      product,
      variant,
      sku: line.sku,
      qty,
    });
  }

  if (items.length === 0) {
    res.status(400);
    throw new Error("No valid items in cart");
  }

  // Enforce Admin-configured Minimum Checkout Value authoritatively
  const minCheckoutSetting = await Setting.findOne({ key: "minimumCheckoutValue" }).lean();
  const minCheckoutValue = minCheckoutSetting
    ? Math.max(0, Number(minCheckoutSetting.value) || 0)
    : 0;
  if (minCheckoutValue > 0 && itemsSubtotal + 1e-6 < minCheckoutValue) {
    const shortfall = Math.max(0, Math.round((minCheckoutValue - itemsSubtotal) * 100) / 100);
    res.status(400);
    throw new Error(
      `Minimum checkout value is AED ${minCheckoutValue.toFixed(2)}. Add AED ${shortfall.toFixed(2)} more to place your order.`
    );
  }

  const shippingQuote = await resolveCheckoutShipping({
    itemsSubtotal,
    cartItems: items,
    destinationCountryCode: shippingAddress.countryCode,
    destinationCountry: shippingAddress.country,
    destinationCity: shippingAddress.city,
    destinationState: shippingAddress.state,
    destinationPostalCode: shippingAddress.pincode,
  });

  if (shippingQuote.unsupportedCountry) {
    res.status(400);
    throw new Error(shippingQuote.error || UAE_ONLY_ERROR_MESSAGE);
  }

  if (shippingQuote.isActivated && shippingQuote.needsCountry) {
    res.status(400);
    throw new Error("Destination country is required to calculate shipping charges");
  }

  const baseShippingFee = Math.max(0, Number(shippingQuote.shippingFee) || 0);
  const actualShippingFee = Math.max(
    baseShippingFee,
    Number(shippingQuote.actualShippingFee ?? shippingQuote.shippingFee) || 0
  );
  const shippingCustomerPercentage =
    shippingQuote.customerShippingPercentage !== undefined && shippingQuote.customerShippingPercentage !== null
      ? Math.max(0, Math.min(100, Number(shippingQuote.customerShippingPercentage)))
      : 100;
  const shippingSubsidyAmount =
    Math.round(Math.max(0, actualShippingFee - baseShippingFee) * 100) / 100;

  const codDeliveryCharge = paymentMethod === "cod"
    ? (hasGlobalCodCharge ? configuredCodCharge : itemCodChargeSum)
    : 0;

  const deliveryCharge = baseShippingFee + codDeliveryCharge;
  let totalAmount = itemsSubtotal + deliveryCharge;

  let discountAmount = 0;
  const cleanCouponCode = couponCode && typeof couponCode === "string" && couponCode.trim() ? couponCode.trim().toUpperCase() : null;
  if (cleanCouponCode) {
    try {
      const couponEval = await evaluateCoupon({
        code: cleanCouponCode,
        user: req.user,
        subtotal: itemsSubtotal,
        items: items,
      });
      if (couponEval.valid) {
        discountAmount = couponEval.discountAmount || 0;
        // Record usage
        if (couponEval.isProductRule && couponEval.matchedProduct && couponEval.rule) {
          couponEval.rule.used = (couponEval.rule.used || 0) + 1;
          if (!couponEval.rule.usedBy) couponEval.rule.usedBy = [];
          if (req.user?._id) {
            const uRec = couponEval.rule.usedBy.find(
              (u) => u.userId && u.userId.toString() === req.user._id.toString()
            );
            if (uRec) {
              uRec.count = (uRec.count || 0) + 1;
            } else {
              couponEval.rule.usedBy.push({ userId: req.user._id, count: 1 });
            }
          }
          if (typeof couponEval.matchedProduct.markModified === "function") {
            couponEval.matchedProduct.markModified("referralCoupons");
          }
          await couponEval.matchedProduct.save();
        } else if (couponEval.couponDoc) {
          const cDoc = couponEval.couponDoc;
          cDoc.usedCount = (cDoc.usedCount || 0) + 1;
          if (!cDoc.usedBy) cDoc.usedBy = [];
          if (req.user?._id) {
            const uRec = cDoc.usedBy.find(
              (u) => u.userId && u.userId.toString() === req.user._id.toString()
            );
            if (uRec) {
              uRec.count = (uRec.count || 0) + 1;
            } else {
              cDoc.usedBy.push({ userId: req.user._id, count: 1 });
            }
          }
          await cDoc.save();
        }
      }
    } catch (couponErr) {
      console.error("Error evaluating coupon during order creation:", couponErr);
    }
  }
  let customerDiscount = 0;
  try {
    const refSettings = await getStoredReferralSettings();
    if (refSettings.generalEnabled !== false && Number(refSettings.customerDiscountValue) > 0 && req.user.referredBy) {
      const priorCount = await Order.countDocuments({
        user: req.user._id,
        paymentStatus: { $ne: "failed" },
      });
      if (priorCount === 0) {
        const isGeneralPercent = String(refSettings.customerDiscountType || "").toLowerCase().includes("percent");
        const val = Number(refSettings.customerDiscountValue);
        customerDiscount += isGeneralPercent ? (itemsSubtotal * val) / 100 : Math.min(val, itemsSubtotal);
      }
    }

    if (refSettings.productEnabled !== false) {
      for (const item of items) {
        if (item.productReferrer || item.productReferralCode) {
          const prodDoc = productById.get(item.productId.toString());
          const prodRef = prodDoc?.productReferral;
          if (!prodRef?.enabled) continue;
          const val = Math.max(0, Number(prodRef.customerDiscountValue) || 0);
          if (val <= 0) continue;
          const isProdPercent = String(prodRef.customerDiscountType || "Percentage (%)").toLowerCase().includes("percent");
          const itemTotal = item.price * item.quantity;
          customerDiscount += isProdPercent ? (itemTotal * val) / 100 : Math.min(val * item.quantity, itemTotal);
        }
      }
    }
  } catch (err) {
    console.error("Error computing referral customer discount:", err);
  }

  const finalCouponDiscount = Math.min(itemsSubtotal, Math.round(discountAmount * 100) / 100);
  const finalProductReferralDiscount = Math.min(
    Math.max(0, itemsSubtotal - finalCouponDiscount),
    Math.round(customerDiscount * 100) / 100
  );
  discountAmount = Math.round((finalCouponDiscount + finalProductReferralDiscount) * 100) / 100;

  const productSubtotalAfterCoupon = Math.max(0, itemsSubtotal - discountAmount);
  const taxAmount = taxRate > 0 ? Math.round(((productSubtotalAfterCoupon * taxRate) / 100) * 100) / 100 : 0;
  totalAmount = productSubtotalAfterCoupon + deliveryCharge + taxAmount;

  const [rewardPointSetting, rewardPointsEnabledSetting] = await Promise.all([
    Setting.findOne({ key: "rewardPointValue" }).lean(),
    Setting.findOne({ key: "rewardPointsEnabled" }).lean(),
  ]);
  const rewardPointsEnabled = rewardPointsEnabledSetting ? rewardPointsEnabledSetting.value !== false : true;
  const pointRate =
    rewardPointSetting && Number(rewardPointSetting.value) > 0
      ? Number(rewardPointSetting.value)
      : 1;

  const hasCustomPoints = req.body.referralPointsToUse !== undefined && req.body.referralPointsToUse !== null;
  const reqPoints = rewardPointsEnabled
    ? (hasCustomPoints ? Number(req.body.referralPointsToUse) : (useReferralPoints ? 999999 : 0))
    : 0;
  let referralDiscount = 0;
  let pointsUsed = 0;
  if (rewardPointsEnabled && reqPoints > 0 && pointRate > 0) {
    const userDoc = await User.findById(req.user._id);
    const availablePoints = Math.max(0, Number(userDoc?.referralPoints ?? userDoc?.walletBalance ?? 0));
    if (availablePoints > 0) {
      const maxPointsByOrder = totalAmount / pointRate;
      pointsUsed = Math.round(Math.min(reqPoints, availablePoints, maxPointsByOrder) * 100) / 100;
      referralDiscount = Math.min(totalAmount, Math.round((pointsUsed * pointRate) * 100) / 100);
      totalAmount = Math.max(0, Math.round((totalAmount - referralDiscount) * 100) / 100);

      if (userDoc) {
        userDoc.referralPoints = Math.max(0, Math.round(((userDoc.referralPoints || 0) - pointsUsed) * 100) / 100);
        userDoc.walletBalance = Math.max(0, Math.round(((userDoc.walletBalance || 0) - pointsUsed) * 100) / 100);
        await userDoc.save();
      }
    }
  }

  const hexSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  const orderNumber = `ORD-${hexSuffix}`;
  const invoiceNumber = `INV-${hexSuffix}`;

  const initialPaymentStatus = paymentStatus && ["paid", "pending", "failed"].includes(String(paymentStatus).toLowerCase())
    ? String(paymentStatus).toLowerCase()
    : "pending";

  const initialPaymentId = paymentId || (initialPaymentStatus === "paid" ? `PAY-${hexSuffix}` : undefined);

  // Atomically deduct stock for each line item (concurrency-safe: prevents overselling & negative stock)
  const deductedLines = [];
  try {
    for (const d of stockDeductions) {
      await deductOrderVariantStockAtomic({
        productId: d.product._id,
        variantId: d.variant._id,
        sku: d.sku,
        qty: d.qty,
        orderNumber,
        adminUserId: req.user?._id || null,
      });
      deductedLines.push(d);
    }
  } catch (stockErr) {
    // Roll back any already-deducted lines if a concurrent order exhausted a later line item
    for (const prev of deductedLines) {
      await rollbackOrderVariantStock({
        productId: prev.product._id,
        variantId: prev.variant._id,
        sku: prev.sku,
        qty: prev.qty,
        orderNumber,
      }).catch(() => {});
    }
    res.status(stockErr.statusCode || 409);
    throw stockErr;
  }

  // Aggregate delivery logistics metadata (weight in kg, fragile flag, package sizes)
  const toKg = (w, unit = "kg") => {
    const val = Number(w) || 0;
    if (val <= 0) return 0;
    if (unit === "g") return val / 1000;
    if (unit === "lb") return val * 0.453592;
    if (unit === "oz") return val * 0.0283495;
    return val;
  };
  const totalWeightKg = Math.round(
    items.reduce((sum, it) => sum + toKg(it.deliveryMeta?.weight, it.deliveryMeta?.weightUnit) * (it.quantity || 1), 0) * 1000
  ) / 1000;
  const hasFragileItems = items.some((it) => Boolean(it.deliveryMeta?.fragile));
  const packageSizes = Array.from(new Set(items.map((it) => it.deliveryMeta?.packageSize).filter(Boolean)));

  const order = await Order.create({
    orderNumber,
    invoiceNumber,
    user: req.user._id,
    items,
    deliveryDetails: {
      totalWeightKg,
      hasFragileItems,
      packageSizes,
    },
    totalAmount,
    taxRate,
    taxAmount,
    deliveryCharge,
    shippingCharge: baseShippingFee,
    actualShippingCharge: actualShippingFee,
    shippingCustomerPercentage,
    shippingSubsidyAmount,
    codFee: codDeliveryCharge,
    paymentMethod,
    address: shippingAddress,
    paymentStatus: initialPaymentStatus,
    paymentId: initialPaymentId,
    orderStatus: "pending",
    couponCode: cleanCouponCode || undefined,
    couponDiscount: finalCouponDiscount,
    productReferralDiscount: finalProductReferralDiscount,
    discountAmount,
    referralDiscount,
    pointsUsed,
  });

  await Cart.findOneAndUpdate({ user: req.user._id }, { $set: { items: [] } });

  // Mark customer as verified once they make at least one purchase
  await User.findByIdAndUpdate(req.user._id, { isVerified: true });

  // Persist customer's destination country along with their saved addresses on first order
  // or backfill missing country on an existing saved address so future checkouts auto-fetch it.
  try {
    const resolvedCountry = String(shippingAddress.country || "").trim();
    const resolvedCountryCode = String(shippingAddress.countryCode || "").trim().toUpperCase();
    if (resolvedCountry || resolvedCountryCode) {
      const existingAddresses = await Address.find({ user: req.user._id });
      if (existingAddresses.length === 0) {
        const nameParts = String(shippingAddress.fullName || "").trim().split(/\s+/).filter(Boolean);
        await Address.create({
          user: req.user._id,
          firstName: nameParts[0] || "",
          lastName: nameParts.slice(1).join(" ") || "",
          fullName: shippingAddress.fullName,
          phone: shippingAddress.phone,
          street: shippingAddress.street,
          city: shippingAddress.city,
          state: shippingAddress.state,
          pincode: shippingAddress.pincode,
          country: resolvedCountry,
          countryCode: resolvedCountryCode,
          type: ["Home", "Office", "Commercial", "Other"].includes(req.body.addressType)
            ? req.body.addressType
            : "Home",
          isDefault: true,
        });
      } else {
        const matchedAddr =
          (addressId && addressId !== "new"
            ? existingAddresses.find((a) => String(a._id) === String(addressId))
            : null) ||
          existingAddresses.find(
            (a) =>
              String(a.street || "").trim().toLowerCase() === String(shippingAddress.street || "").trim().toLowerCase() &&
              String(a.city || "").trim().toLowerCase() === String(shippingAddress.city || "").trim().toLowerCase() &&
              String(a.pincode || "").trim().toLowerCase() === String(shippingAddress.pincode || "").trim().toLowerCase()
          );

        if (matchedAddr && (!matchedAddr.countryCode || !matchedAddr.country)) {
          matchedAddr.country = resolvedCountry || matchedAddr.country;
          matchedAddr.countryCode = resolvedCountryCode || matchedAddr.countryCode;
          await matchedAddr.save();
        }
      }
    }
  } catch (addrSyncErr) {
    console.error("Non-fatal saved address country sync error:", addrSyncErr);
  }

  if (initialPaymentStatus === "paid") {
    await logTransaction(
      req.user._id,
      totalAmount,
      "payment",
      paymentMethod,
      "completed",
      `Online payment completed for order #${order.orderNumber}`,
      order._id
    );
  }

  // Notify user in app
  await sendNotification(
    req.user._id,
    "Order Placed!",
    `Your order ${order.orderNumber} has been placed successfully.`,
    "order",
    `/orders/${order.orderNumber}`
  );

  // Notify admin users of new order (Item 3)
  try {
    const adminUsers = await User.find({ role: { $in: ["admin", "superadmin"] } }).select("_id");
    for (const adm of adminUsers) {
      sendNotification(
        adm._id,
        "New Order Placed",
        `New order #${order.orderNumber} for AED ${order.totalAmount} was placed by ${req.user.name || "Customer"}.`,
        "order",
        "/orders"
      ).catch(() => {});
    }
    // Real-time synchronization event (customer & admins)
    notifyOrderCreated(order);
  } catch (notifErr) {
    console.error("Admin notification error on order placement:", notifErr);
  }

  // Grant product referral rewards immediately (idempotent; reversed if order is cancelled)
  try {
    await rewardReferrer(order);
  } catch (refRewardErr) {
    console.error("Product referral reward error on order placement:", refRewardErr);
  }

  // Trigger WhatsApp order confirmation notification in background
  handleOrderPlaced(order._id);

  // Automatically enqueue SkyNet UAE domestic booking on order placement for paid online orders AND COD orders
  const normalizedMethod = String(paymentMethod || "").toLowerCase();
  if (initialPaymentStatus === "paid" || normalizedMethod === "cod") {
    enqueueShipmentBookingForOrder(order._id, {
      trigger: initialPaymentStatus === "paid" ? "order_paid" : "order_placed_cod",
      actor: req.user || null,
    }).catch(() => {});
  }

  // Invalidate affected product, inventory, homepage, and dashboard caches after order commit
  cacheService.invalidateOrders(
    Array.isArray(order.items) ? order.items.map((it) => it.productId).filter(Boolean) : []
  );

  // Return customer-safe order payload without internal shipping subsidy/percentage details
  const customerOrderObj = order.toObject ? order.toObject() : { ...order };
  delete customerOrderObj.actualShippingCharge;
  delete customerOrderObj.shippingCustomerPercentage;
  delete customerOrderObj.shippingSubsidyAmount;

  res.status(201).json(customerOrderObj);
});

export const handleOrderPlaced = async (orderId) => {
  try {
    const orderWithDetails = await Order.findById(orderId)
      .populate("user", "name phone email")
      .populate("items.productId", "name title");
    if (orderWithDetails) {
      sendOrderConfirmation(orderWithDetails).catch((err) =>
        console.error("WhatsApp notification background error:", err)
      );
    }
  } catch (err) {
    console.error("Failed to fetch order for WhatsApp notification:", err);
  }
};

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const rawStatus = req.body.orderStatus || req.body.status;

  if (!rawStatus) {
    res.status(400);
    throw new Error("Order status is required");
  }

  const order = await Order.findById(id);
  if (!order) {
    res.status(404);
    throw new Error("Order not found");
  }

  const normalizedStatus = String(rawStatus).toLowerCase();
  order.orderStatus = normalizedStatus;
  if (normalizedStatus === "delivered") {
    if (!order.deliveredAt) {
      order.deliveredAt = new Date();
    }
    if ((order.paymentMethod || "").toLowerCase() === "cod" && order.paymentStatus === "pending") {
      order.paymentStatus = "paid";
    }
  }
  if (req.body.cancellationReason || req.body.reason || req.body.notes) {
    order.cancellationReason = req.body.cancellationReason || req.body.reason || req.body.notes;
    order.cancelledAt = new Date();
    order.cancelledBy = req.user?.role || "admin";
  }
  if (req.body.carrier !== undefined) order.carrier = req.body.carrier;
  if (req.body.trackingNo !== undefined || req.body.trackingNumber !== undefined) {
    order.trackingNumber = req.body.trackingNo || req.body.trackingNumber;
  }
  if (req.body.estimatedDelivery !== undefined) {
    const rawEta = String(req.body.estimatedDelivery || "").trim();
    if (!rawEta) {
      order.estimatedDelivery = null;
    } else {
      const parsedEta = new Date(rawEta);
      if (!Number.isNaN(parsedEta.getTime())) {
        order.estimatedDelivery = parsedEta;
      }
    }
  }
  await order.save();

  // Keep linked outbound Shipment ETA in sync when admin sets/clears estimatedDelivery
  if (req.body.estimatedDelivery !== undefined) {
    await Shipment.updateMany(
      {
        order: order._id,
        $or: [{ shipmentType: "outbound" }, { shipmentType: { $exists: false } }],
        isActive: true,
      },
      { $set: { estimatedDeliveryAt: order.estimatedDelivery || null } }
    ).catch(() => {});
  }

  try {
    notifyOrderStatusChanged(order);
  } catch (_) {}

  cacheService.invalidateOrders(
    Array.isArray(order.items) ? order.items.map((it) => it.productId).filter(Boolean) : []
  );

  // Non-blocking SkyNet international shipping enqueue when COD order is confirmed/accepted (or paid order confirmed)
  if (["confirmed", "processing"].includes(normalizedStatus)) {
    enqueueShipmentBookingForOrder(order._id, {
      trigger: `order_status_${normalizedStatus}`,
      actor: req.user || null,
    }).catch(() => {});
  }

  // Push customer notifications on status transitions
  if (normalizedStatus !== "cancelled") {
    try {
      const statusTitle = `Order ${normalizedStatus.charAt(0).toUpperCase() + normalizedStatus.slice(1)}`;
      sendNotification(
        order.user,
        statusTitle,
        `Your order #${order.orderNumber} is now ${normalizedStatus}.`,
        "order",
        `/orders/${order.orderNumber}`
      ).catch(() => {});
    } catch (_) {}
  }

  // If order is cancelled, notify user
  if (normalizedStatus === "cancelled") {
    try {
      sendNotification(
        order.user,
        "Order Cancelled",
        `Your order #${order.orderNumber} was cancelled. Reason: ${order.cancellationReason || "Cancelled by admin"}`,
        "order",
        "/orders"
      ).catch(() => {});
    } catch (_) {}
  }

  // If order is delivered, reward the referrer (non-fatal)
  if (normalizedStatus === "delivered") {
    try {
      await rewardReferrer(order);
    } catch (refErr) {
      console.error("Non-fatal error in rewardReferrer on delivery:", refErr);
    }
  }

  // If order is cancelled, return any referral points, reverse referral rewards, and cancel SkyNet shipment
  if (normalizedStatus === "cancelled") {
    try {
      await refundReferralPoints(order);
      await revokeOrderReferralRewards(order);
    } catch (cancelRefErr) {
      console.error("Non-fatal error reversing referral rewards on cancel:", cancelRefErr);
    }
    await cancelShipmentsForOrder(order._id, {
      reason: order.cancellationReason || "Cancelled by administrator",
      actor: req.user || null,
      triggeredBy: "admin",
    }).catch(() => {});
  }

  res.json(order);
});

export const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id })
    .populate("shipment", "awbNumber shipmentStatus bookingStatus estimatedDeliveryAt serviceCode")
    .sort({ createdAt: -1 })
    .lean();
  const productIds = orders.flatMap((order) => order.items.map((item) => item.productId).filter(Boolean));
  const products = await Product.find({ _id: { $in: productIds } }).select("title images variants").lean();
  const productsById = new Map(products.map((product) => [product._id.toString(), product]));

  // Also query any returns for this user to attach up-to-date return & refund status
  const userReturns = await Return.find({ userId: req.user._id }).lean();
  const returnsByOrderId = new Map();
  for (const ret of userReturns) {
    const ordKey = (ret.orderId?._id || ret.orderId || "").toString();
    if (ordKey) {
      returnsByOrderId.set(ordKey, ret);
    }
  }

  const ordersWithImages = orders.map((order) => {
    const shortCode = (order._id || "").toString().slice(-6).toUpperCase();
    const orderNumber = order.orderNumber || `ORD-${shortCode}`;
    const invoiceNumber = order.invoiceNumber || `INV-${shortCode}`;

    const linkedReturn = returnsByOrderId.get(order._id.toString());
    const effectiveReturnStatus = linkedReturn?.status || order.returnStatus || "none";
    const effectiveReturnId = linkedReturn?._id || order.returnId || null;
    const effectiveRefundAmount = linkedReturn?.refundAmount ?? order.refundAmount ?? 0;
    const effectiveRefundMethod = linkedReturn?.refundMethod || order.refundMethod || "Original Payment Method";
    const effectiveReturnDeliveryStatus = linkedReturn?.deliveryStatus || "Pickup Pending";
    const effectiveReturnTracking = linkedReturn?.tracking || "";

    const isForceReturn = Boolean(order.isForceReturn || linkedReturn?.isForce || linkedReturn?.tag?.includes("Force"));
    const forceReturnType = order.forceReturnType || linkedReturn?.type || "Force Return";
    const forceReturnReason = order.forceReturnReason || linkedReturn?.reason || "";
    const forceReturnAdminNotes = order.forceReturnAdminNotes || linkedReturn?.adminNotes || "";
    const forceReturnDate = order.forceReturnDate || linkedReturn?.requestDate || linkedReturn?.createdAt || null;
    const forceReturnInitiatedBy = order.forceReturnInitiatedBy || "Administrator";

    const {
      actualShippingCharge: _omitActual,
      shippingCustomerPercentage: _omitPct,
      shippingSubsidyAmount: _omitSubsidy,
      ...customerSafeOrder
    } = order;

    return {
      ...customerSafeOrder,
      orderNumber,
      invoiceNumber,
      estimatedDelivery: order.estimatedDelivery || order.shipment?.estimatedDeliveryAt || null,
      isForceReturn,
      forceReturnType,
      forceReturnReason,
      forceReturnAdminNotes,
      forceReturnDate,
      forceReturnInitiatedBy,
      cancellationReason: order.cancellationReason || linkedReturn?.adminNotes || "",
      rejectionReason: order.cancellationReason || linkedReturn?.adminNotes || "",
      cancelledBy: order.cancelledBy || (order.orderStatus === "cancelled" ? "user" : "admin"),
      returnRejectionReason: linkedReturn?.adminNotes || "",
      returnStatus: effectiveReturnStatus,
      returnId: effectiveReturnId,
      refundAmount: effectiveRefundAmount,
      refundMethod: effectiveRefundMethod,
      returnDeliveryStatus: effectiveReturnDeliveryStatus,
      returnTracking: effectiveReturnTracking,
      items: order.items.map((item) => {
        if (item.image) return item;
        const product = productsById.get(item.productId?.toString());
        const variant = product?.variants?.find((entry) => entry.sku === item.sku);
        return {
          ...item,
          title: item.title || product?.title || "Product",
          image: variant?.image || product?.images?.[0] || null,
        };
      }),
    };
  });

  res.json(ordersWithImages);
});

export const getAllOrdersAdmin = asyncHandler(async (req, res) => {
  const orders = await Order.find()
    .populate("user", "name email")
    .populate("returnId")
    .populate("shipment", "awbNumber shipmentStatus bookingStatus estimatedDeliveryAt serviceCode")
    .sort({ createdAt: -1 })
    .lean();

  const formatted = orders.map((o) => {
    const shortCode = (o._id || "").toString().slice(-6).toUpperCase();
    const itemsSubtotal = (o.items || []).reduce((sum, it) => sum + (it.price || 0) * (it.quantity || 1), 0);
    const discountAmount = Number(o.discountAmount || 0);
    const shippingCharge = o.shippingCharge !== undefined ? o.shippingCharge : (o.paymentMethod === "cod" ? 0 : o.deliveryCharge || 0);
    const codFee = o.codFee !== undefined ? o.codFee : (o.paymentMethod === "cod" ? o.deliveryCharge || 0 : 0);
    const referralDiscount = Number(o.referralDiscount || 0);

    const productSubtotalAfterCoupon = Math.max(0, itemsSubtotal - discountAmount);
    const calculatedTotal = Math.max(0, productSubtotalAfterCoupon + shippingCharge + codFee - referralDiscount);

    return {
      ...o,
      orderNumber: o.orderNumber || `ORD-${shortCode}`,
      invoiceNumber: o.invoiceNumber || `INV-${shortCode}`,
      estimatedDelivery: o.estimatedDelivery || o.shipment?.estimatedDeliveryAt || null,
      discountAmount,
      referralDiscount,
      totalAmount: o.totalAmount != null ? o.totalAmount : calculatedTotal,
    };
  });
  res.json(formatted);
});

export const getOrdersByUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const orders = await Order.find({ user: userId }).sort({ createdAt: -1 });
  res.json(orders);
});

export const getOrderById = asyncHandler(async (req, res) => {
  const cleanId = String(req.params.id || "").trim().replace(/^#+/, "");
  const isObjectId = mongoose.Types.ObjectId.isValid(cleanId);
  const escaped = cleanId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const orConditions = [
    { orderNumber: new RegExp(`^${escaped}$`, "i") },
    { trackingNumber: new RegExp(`^${escaped}$`, "i") },
  ];
  if (isObjectId) {
    orConditions.unshift({ _id: cleanId });
  }
  const order = await Order.findOne({ $or: orConditions })
    .populate("user", "name email phone")
    .populate("items.productId", "title images variants")
    .populate("shipment", "awbNumber shipmentStatus bookingStatus estimatedDeliveryAt serviceCode");

  const userRole = String(req.user?.role || "").toLowerCase();
  const isPrivileged = ["admin", "superadmin", "ghost_admin"].includes(userRole);
  if (!order || (order.user?._id?.toString() !== req.user._id.toString() && order.user?.toString() !== req.user._id.toString() && !isPrivileged)) {
    res.status(404);
    throw new Error("Order not found");
  }
  const shortCode = (order._id || "").toString().slice(-6).toUpperCase();
  const orderObj = order.toObject ? order.toObject() : order;
  orderObj.orderNumber = orderObj.orderNumber || `ORD-${shortCode}`;
  orderObj.invoiceNumber = orderObj.invoiceNumber || `INV-${shortCode}`;
  orderObj.status = orderObj.orderStatus;
  orderObj.estimatedDelivery = orderObj.estimatedDelivery || orderObj.shipment?.estimatedDeliveryAt || null;

  // Enrich item images and titles from populated productId
  orderObj.items = (orderObj.items || []).map((item) => {
    const product = item.productId && typeof item.productId === "object" ? item.productId : null;
    const variant = product?.variants?.find((v) => v.sku === item.sku);
    return {
      ...item,
      title: item.title || product?.title || "Product",
      image: item.image || variant?.image || product?.images?.[0] || null,
    };
  });

  // Provide consistent shippingAddress mirror alongside address
  if (orderObj.address && !orderObj.shippingAddress) {
    orderObj.shippingAddress = {
      fullName: orderObj.address.fullName || orderObj.user?.name || "",
      street: orderObj.address.street || "",
      city: orderObj.address.city || "",
      state: orderObj.address.state || "",
      zipCode: orderObj.address.pincode || "",
      postalCode: orderObj.address.pincode || "",
      country: orderObj.address.country || "UAE",
      phone: orderObj.address.phone || orderObj.user?.phone || "",
    };
  }

  const itemsSubtotal = (orderObj.items || []).reduce((sum, it) => sum + (it.price || 0) * (it.quantity || 1), 0);
  const discountAmount = Number(orderObj.discountAmount || 0);
  const shippingCharge = orderObj.shippingCharge !== undefined ? orderObj.shippingCharge : (orderObj.paymentMethod === "cod" ? 0 : orderObj.deliveryCharge || 0);
  const codFee = orderObj.codFee !== undefined ? orderObj.codFee : (orderObj.paymentMethod === "cod" ? orderObj.deliveryCharge || 0 : 0);
  const referralDiscount = Number(orderObj.referralDiscount || 0);
  const productSubtotalAfterCoupon = Math.max(0, itemsSubtotal - discountAmount);

  orderObj.discountAmount = discountAmount;
  orderObj.totalAmount = orderObj.totalAmount != null ? orderObj.totalAmount : Math.max(0, productSubtotalAfterCoupon + shippingCharge + codFee - referralDiscount);

  // Attach linked return and force return details if available
  try {
    const Return = (await import("../models/Return.js")).default;
    const linkedReturn = await Return.findOne({ orderId: order._id }).lean();
    if (linkedReturn) {
      orderObj.isForceReturn = Boolean(orderObj.isForceReturn || linkedReturn.isForce || linkedReturn.tag?.includes("Force"));
      orderObj.forceReturnType = orderObj.forceReturnType || linkedReturn.type || "Force Return";
      orderObj.forceReturnReason = orderObj.forceReturnReason || linkedReturn.reason || "";
      orderObj.forceReturnAdminNotes = orderObj.forceReturnAdminNotes || linkedReturn.adminNotes || "";
      orderObj.forceReturnDate = orderObj.forceReturnDate || linkedReturn.requestDate || linkedReturn.createdAt;
      orderObj.forceReturnInitiatedBy = orderObj.forceReturnInitiatedBy || "Administrator";
      orderObj.returnStatus = linkedReturn.status || orderObj.returnStatus;
      orderObj.refundAmount = linkedReturn.refundAmount ?? orderObj.refundAmount;
      orderObj.returnDeliveryStatus = linkedReturn.deliveryStatus || orderObj.returnDeliveryStatus;
      orderObj.returnTracking = linkedReturn.tracking || orderObj.returnTracking;
    }
  } catch (_) {}

  // Strip internal shipping subsidy/percentage metadata for non-admin customer requests
  if (!isPrivileged) {
    delete orderObj.actualShippingCharge;
    delete orderObj.shippingCustomerPercentage;
    delete orderObj.shippingSubsidyAmount;
  }

  res.json(orderObj);
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  const isObjectId = mongoose.Types.ObjectId.isValid(targetId) && /^[0-9a-fA-F]{24}$/.test(String(targetId));

  const order = await Order.findOne(
    isObjectId
      ? { $or: [{ _id: targetId }, { orderNumber: String(targetId).toUpperCase() }] }
      : { orderNumber: String(targetId).toUpperCase() }
  );

  if (!order) {
    res.status(404);
    throw new Error("Order not found");
  }

  const userId = order.user?._id ? order.user._id.toString() : order.user?.toString();
  if (userId !== req.user._id.toString() && req.user.role !== "admin" && req.user.role !== "superadmin") {
    res.status(401);
    throw new Error("Not authorized to cancel this order");
  }

  const currentStatus = (order.orderStatus || "").toLowerCase();
  if (!["pending", "processing", "placed", "confirmed"].includes(currentStatus)) {
    res.status(400);
    throw new Error(`Cannot cancel order in ${order.orderStatus} status. Only pending or processing orders can be cancelled.`);
  }

  const reason = req.body?.reason || req.body?.cancellationReason || "Customer cancelled order";
  order.orderStatus = "cancelled";
  order.cancellationReason = reason;
  order.cancelledAt = new Date();
  order.cancelledBy = (req.user?.role === "admin" || req.user?.role === "superadmin") ? "admin" : "user";
  await order.save();

  // Return referral points used on this order back to the user and reverse product referral rewards
  const refundedPoints = await refundReferralPoints(order);
  await revokeOrderReferralRewards(order);

  // Restore exact variant & inventory stock with movement audit trail
  if (Array.isArray(order.items)) {
    for (const item of order.items) {
      if (!item.productId) continue;
      await restoreVariantAndInventoryStock({
        productId: item.productId,
        variantId: item.variantId || null,
        sku: item.sku || "",
        qty: item.quantity || 1,
        movementCategory: "order_cancellation",
        reason: `Order #${order.orderNumber || order._id} cancelled - stock restored`,
        referenceId: order.orderNumber || String(order._id),
        adminUserId: req.user?._id || null,
        by: req.user?.name || "System",
      });
    }
  }

  // Notify admins that user cancelled an order
  try {
    const adminUsers = await User.find({ role: { $in: ["admin", "superadmin"] } });
    const orderNum = order.orderNumber || order._id.toString().slice(-8).toUpperCase();
    const customerName = req.user?.name || order.address?.fullName || "Customer";
    const amount = order.totalAmount != null ? ` (AED ${order.totalAmount})` : "";
    for (const admin of adminUsers) {
      await sendNotification(
        admin._id,
        "Order Cancelled by User",
        `${customerName} cancelled Order #${orderNum}${amount}. Reason: ${reason}`,
        "order_cancelled",
        "/orders"
      );
    }
  } catch (adminNotifErr) {
    console.error("Failed to notify admins of cancelled order:", adminNotifErr);
  }

  // Automatically cancel linked SkyNet shipment & any pending SkyNet booking job
  const shipmentCancellation = await cancelShipmentsForOrder(order._id, {
    reason,
    actor: req.user || null,
    triggeredBy: (req.user?.role === "admin" || req.user?.role === "superadmin") ? "admin" : "user",
  });

  // Real-time synchronization event for order cancellation
  notifyOrderCancelled(
    order,
    reason,
    (req.user?.role === "admin" || req.user?.role === "superadmin") ? "admin" : "user"
  );

  // Invalidate affected product stock, inventory, homepage, and dashboard caches
  cacheService.invalidateOrders(
    Array.isArray(order.items) ? order.items.map((it) => it.productId).filter(Boolean) : []
  );

  res.json({
    message: refundedPoints > 0
      ? `Order cancelled successfully. ${refundedPoints} referral points returned to your account.`
      : "Order cancelled successfully",
    order,
    refundedPoints,
    shipmentCancellation,
  });
});
