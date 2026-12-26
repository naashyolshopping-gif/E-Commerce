import asyncHandler from "express-async-handler";
import Stripe from "stripe";
import Order from "../models/Order.js";
import Transaction from "../models/Transactions.js";
import Cart from "../models/Cart.js";
import Product from "../models/Product.js";
import Setting from "../models/Setting.js";
import Coupon from "../models/Coupon.js";
import User from "../models/User.js";
import { logTransaction } from "./transactionController.js";
import { rewardReferrer, getStoredReferralSettings } from "./referralController.js";
import { sendOrderConfirmation } from "../utils/whatsappService.js";
import { enqueueShipmentBookingForOrder } from "../modules/shipping/skynet/queue/shipmentQueue.js";
import { resolveCheckoutShipping } from "../services/checkoutShippingService.js";
import { UAE_ONLY_ERROR_MESSAGE } from "../modules/shipping/skynet/utils/validation.js";
import Address from "../models/Address.js";

const triggerOrderConfirmationWhatsApp = (orderId) => {
  Order.findById(orderId)
    .populate("user", "name phone email")
    .then((populatedOrder) => {
      if (populatedOrder) {
        return sendOrderConfirmation(populatedOrder);
      }
    })
    .catch((err) =>
      console.error("WhatsApp order confirmation background error:", err)
    );
};

// @desc    Get all payments & stats for admin from real database orders
// @route   GET /api/payments/admin
// @access  Private/Admin
export const getAdminPayments = asyncHandler(async (req, res) => {
  const orders = await Order.find()
    .populate("user", "name email phone")
    .sort({ createdAt: -1 })
    .lean();

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  let totalRevenue = 0;
  let pendingAmount = 0;
  let paidThisMonth = 0;
  let paidCount = 0;
  let pendingCount = 0;

  const payments = orders.map((order) => {
    const amount = Number(order.totalAmount) || 0;
    const status = (order.paymentStatus || "pending").toLowerCase();
    const orderDate = new Date(order.createdAt || Date.now());

    if (status === "paid") {
      totalRevenue += amount;
      paidCount += 1;
      if (orderDate.getMonth() === currentMonth && orderDate.getFullYear() === currentYear) {
        paidThisMonth += amount;
      }
    } else if (status === "pending") {
      pendingAmount += amount;
      pendingCount += 1;
    }

    const itemsSummary = order.items && order.items.length > 0
      ? order.items.map((i) => `${i.quantity || 1}x ${i.title || "Item"}`).join(", ")
      : "1 item";

    const rawMethod = String(order.paymentMethod || "card").toLowerCase();
    const formattedMethod = rawMethod === "cod" ? "COD" : rawMethod === "card" ? "Card" : rawMethod.toUpperCase();

    return {
      _id: order._id,
      orderId: order._id,
      orderNumber: order.orderNumber || `ORD-${order._id.toString().slice(-6).toUpperCase()}`,
      invoiceNumber: order.invoiceNumber || `INV-${order._id.toString().slice(-6).toUpperCase()}`,
      paymentId: order.paymentId || `PAY-${order._id.toString().slice(-6).toUpperCase()}`,
      name: order.user?.name || order.address?.fullName || "Customer",
      email: order.user?.email || "N/A",
      phone: order.user?.phone || order.address?.phone || "",
      amount: `AED ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      amountNum: amount,
      referralDiscount: order.referralDiscount || 0,
      pointsUsed: order.pointsUsed || 0,
      couponCode: order.couponCode || "",
      discountAmount: order.discountAmount || 0,
      orders: itemsSummary,
      itemsCount: order.items?.length || 1,
      paymentMethod: formattedMethod,
      dueDate: orderDate.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }),
      rawDate: orderDate.toISOString(),
      status: status === "paid" ? "Paid" : status === "pending" ? "Pending" : status === "failed" ? "Failed" : "Refunded",
      orderStatus: order.orderStatus || "pending",
    };
  });

  res.json({
    payments,
    stats: {
      totalRevenue,
      pendingAmount,
      paidThisMonth,
      totalTransactions: orders.length,
      paidCount,
      pendingCount,
    },
  });
});

// @desc    Update order payment status
// @route   PUT /api/payments/admin/:id/status
// @access  Private/Admin
export const updatePaymentStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { paymentStatus, status } = req.body;
  const newStatus = (paymentStatus || status || "").toLowerCase();

  if (!["paid", "pending", "failed", "refunded"].includes(newStatus)) {
    res.status(400);
    throw new Error("Invalid payment status. Allowed: paid, pending, failed, refunded");
  }

  const existingOrder = await Order.findById(id).select("paymentStatus orderStatus user totalAmount paymentMethod");
  if (!existingOrder) {
    res.status(404);
    throw new Error("Order not found");
  }

  const oldStatus = existingOrder.paymentStatus;
  const order = await Order.findByIdAndUpdate(
    id,
    { $set: { paymentStatus: newStatus } },
    { new: true }
  ).populate("user", "name email");

  // Log transaction (non-fatal)
  const orderUserId = order?.user?._id || existingOrder.user;
  if (orderUserId) {
    try {
      await logTransaction(
        orderUserId,
        order.totalAmount,
        newStatus === "refunded" ? "refund" : "payment",
        order.paymentMethod || "card",
        newStatus === "paid" ? "completed" : newStatus,
        `Payment status updated to ${newStatus} for order #${order._id}`,
        order._id
      );
    } catch (txErr) {
      console.error("Non-fatal transaction log error on payment update:", txErr);
    }
  }

  // If newly marked as paid, enqueue eligible SkyNet shipment booking non-blockingly
  if (newStatus === "paid" && oldStatus !== "paid") {
    enqueueShipmentBookingForOrder(order._id, {
      trigger: "admin_payment_marked_paid",
      actor: req.user || null,
    }).catch(() => {});
  }

  // If newly marked as paid and order is delivered, reward referrer if eligible (non-fatal)
  if (newStatus === "paid" && oldStatus !== "paid" && order.orderStatus === "delivered") {
    try {
      await rewardReferrer({ ...order.toObject(), user: orderUserId });
    } catch (refErr) {
      console.error("Non-fatal referral reward error on payment update:", refErr);
    }
  }

  res.json({
    message: `Payment status updated to ${newStatus}`,
    order,
  });
});

// @desc    Create Stripe Payment Intent
// @route   POST /api/payments/create-intent
// @access  Private
export const createPaymentIntent = asyncHandler(async (req, res) => {
  const { orderId } = req.body;
  if (!orderId) {
    res.status(400);
    throw new Error("Order ID is required");
  }

  const order = await Order.findById(orderId);
  if (!order) {
    res.status(404);
    throw new Error("Order not found");
  }

  if (order.user.toString() !== req.user._id.toString()) {
    res.status(403);
    throw new Error("Not authorized to pay for this order");
  }

  if (order.paymentStatus === "paid") {
    res.status(400);
    throw new Error("Order is already paid");
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  
  // Convert totalAmount to smallest currency unit (e.g. fils for AED)
  const amount = Math.round(order.totalAmount * 100);

  const paymentIntent = await stripe.paymentIntents.create({
    amount,
    currency: "aed",
    metadata: {
      orderId: order._id.toString(),
      userId: req.user._id.toString(),
    },
  });

  res.json({
    clientSecret: paymentIntent.client_secret,
    paymentIntentId: paymentIntent.id,
    orderId: order._id,
    totalAmount: order.totalAmount,
  });
});

// @desc    Create Stripe Payment Intent directly from Cart
// @route   POST /api/payments/create-intent-cart
// @access  Private
export const createPaymentIntentFromCart = asyncHandler(async (req, res) => {
  const { couponCode, useReferralPoints, referralPointsToUse, productReferrals, address, addressId } = req.body;

  const cart = await Cart.findOne({ user: req.user._id }).populate("items.product");
  if (!cart || !cart.items.length) {
    res.status(400);
    throw new Error("Cart is empty");
  }

  let itemsSubtotal = 0;
  const cartItemsForShipping = [];
  for (const line of cart.items) {
    if (!line.product) continue;
    const product = await Product.findById(line.product._id);
    if (!product || !product.isActive) continue;

    const variant = (line.variantId && product.variants.id(line.variantId)) ||
      product.variants.find((v) => v.sku === line.sku) ||
      product.variants[0];
    if (!variant || !variant.isActive) continue;

    const qty = Math.min(line.quantity, variant.currentStock);
    if (qty < 1) continue;

    itemsSubtotal += variant.sellingPrice * qty;
    cartItemsForShipping.push({
      quantity: qty,
      product,
      variant,
    });
  }

  if (itemsSubtotal === 0) {
    res.status(400);
    throw new Error("Total amount is 0");
  }

  let discountAmount = 0;
  const cleanCouponCode = couponCode && typeof couponCode === "string" && couponCode.trim() ? couponCode.trim().toUpperCase() : null;
  if (cleanCouponCode) {
    const coupon = await Coupon.findOne({ code: cleanCouponCode, isActive: true });
    if (coupon && (!coupon.expiryDate || new Date(coupon.expiryDate) >= new Date()) && (coupon.usageLimit == null || coupon.usedCount < coupon.usageLimit)) {
      if (coupon.discountType === "percentage") {
        discountAmount = (itemsSubtotal * (coupon.discountValue || 0)) / 100;
      } else {
        discountAmount = Math.min(coupon.discountValue || 0, itemsSubtotal);
      }
      discountAmount = Math.min(discountAmount, itemsSubtotal);
    }
  }

  let destAddr = address || {};
  if (addressId && addressId !== "new" && !destAddr.countryCode && !destAddr.country) {
    const saved = await Address.findOne({ _id: addressId, user: req.user._id }).lean();
    if (saved) {
      destAddr = {
        country: saved.country || "",
        countryCode: saved.countryCode || "",
        city: saved.city || "",
        state: saved.state || "",
        pincode: saved.pincode || "",
      };
    }
  }

  const shippingQuote = await resolveCheckoutShipping({
    itemsSubtotal,
    cartItems: cartItemsForShipping,
    destinationCountryCode: destAddr.countryCode || "",
    destinationCountry: destAddr.country || "",
    destinationCity: destAddr.city || "",
    destinationState: destAddr.state || "",
    destinationPostalCode: destAddr.pincode || "",
  });

  if (shippingQuote.unsupportedCountry) {
    res.status(400);
    throw new Error(shippingQuote.error || UAE_ONLY_ERROR_MESSAGE);
  }

  if (shippingQuote.isActivated && shippingQuote.needsCountry) {
    res.status(400);
    throw new Error("Please select your destination country before proceeding to payment");
  }

  const shipping = Math.max(0, Number(shippingQuote.shippingFee) || 0);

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
      for (const line of cart.items) {
        if (!line.product) continue;
        const prodRef = line.product?.productReferral;
        if (!prodRef?.enabled) continue;
        const val = Math.max(0, Number(prodRef.customerDiscountValue) || 0);
        if (val <= 0) continue;

        const prodIdStr = line.product._id.toString();
        const rawRefCode =
          line.productReferralCode ||
          (productReferrals && productReferrals[prodIdStr]) ||
          req.body.productReferralCode ||
          null;
        const cleanRefCode = rawRefCode && typeof rawRefCode === "string" && rawRefCode.trim() ? rawRefCode.trim() : null;
        if (!cleanRefCode) continue;

        const escapedCode = cleanRefCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const refUser = await User.findOne({
          referralCode: { $regex: new RegExp(`^${escapedCode}$`, "i") },
        }).select("_id");
        if (!refUser || refUser._id.toString() === req.user._id.toString()) continue;

        const v =
          (line.variantId && line.product?.variants?.id?.(line.variantId)) ||
          line.product?.variants?.find((va) => va.sku === line.sku) ||
          line.product?.variants?.[0];
        const pr = v?.sellingPrice || line.product?.offerPrice || line.product?.price || 0;
        const qty = line.quantity || 1;
        const itemTotal = pr * qty;
        const isProdPercent = String(prodRef.customerDiscountType || "Percentage (%)").toLowerCase().includes("percent");
        customerDiscount += isProdPercent ? (itemTotal * val) / 100 : Math.min(val * qty, itemTotal);
      }
    }
  } catch (err) {
    console.error("Error calculating referral customer discount for payment intent:", err);
  }

  discountAmount = Math.min(itemsSubtotal, Math.round((discountAmount + customerDiscount) * 100) / 100);

  // Enforce Admin-configured Minimum Checkout Value before creating a Stripe PaymentIntent
  const minCheckoutSetting = await Setting.findOne({ key: "minimumCheckoutValue" }).lean();
  const minCheckoutValue = minCheckoutSetting
    ? Math.max(0, Number(minCheckoutSetting.value) || 0)
    : 0;
  if (minCheckoutValue > 0 && itemsSubtotal + 1e-6 < minCheckoutValue) {
    const shortfall = Math.max(0, Math.round((minCheckoutValue - itemsSubtotal) * 100) / 100);
    res.status(400);
    throw new Error(
      `Minimum checkout value is AED ${minCheckoutValue.toFixed(2)}. Add AED ${shortfall.toFixed(2)} more to proceed with payment.`
    );
  }

  const taxRateSetting = await Setting.findOne({ key: "taxRate" }).lean();
  const taxRate = taxRateSetting ? Math.max(0, Number(taxRateSetting.value) || 0) : 0;

  const productSubtotalAfterCoupon = Math.max(0, itemsSubtotal - discountAmount);
  const taxAmount = taxRate > 0 ? Math.round(((productSubtotalAfterCoupon * taxRate) / 100) * 100) / 100 : 0;
  let totalAmount = productSubtotalAfterCoupon + shipping + taxAmount;

  const [rewardPointSetting, rewardPointsEnabledSetting] = await Promise.all([
    Setting.findOne({ key: "rewardPointValue" }).lean(),
    Setting.findOne({ key: "rewardPointsEnabled" }).lean(),
  ]);
  const rewardPointsEnabled = rewardPointsEnabledSetting ? rewardPointsEnabledSetting.value !== false : true;
  const pointRate =
    rewardPointSetting && Number(rewardPointSetting.value) > 0
      ? Number(rewardPointSetting.value)
      : 1;

  const hasCustomPoints = referralPointsToUse !== undefined && referralPointsToUse !== null;
  const reqPoints = rewardPointsEnabled
    ? (hasCustomPoints ? Number(referralPointsToUse) : (useReferralPoints ? 999999 : 0))
    : 0;
  let referralDiscount = 0;
  if (rewardPointsEnabled && reqPoints > 0 && pointRate > 0) {
    const userDoc = await User.findById(req.user._id);
    const availablePoints = Math.max(0, Number(userDoc?.referralPoints ?? userDoc?.walletBalance ?? 0));
    if (availablePoints > 0) {
      const maxPointsByOrder = totalAmount / pointRate;
      const pointsUsed = Math.round(Math.min(reqPoints, availablePoints, maxPointsByOrder) * 100) / 100;
      referralDiscount = Math.min(totalAmount, Math.round((pointsUsed * pointRate) * 100) / 100);
      totalAmount = Math.max(0, Math.round((totalAmount - referralDiscount) * 100) / 100);
    }
  }

  const amount = Math.round(totalAmount * 100);

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const paymentIntent = await stripe.paymentIntents.create({
    amount,
    currency: "aed",
    metadata: {
      userId: req.user._id.toString(),
      isFromCart: "true"
    },
  });

  res.json({
    clientSecret: paymentIntent.client_secret,
    paymentIntentId: paymentIntent.id,
    totalAmount,
    shippingFee: shipping,
  });
});

// @desc    Verify Stripe Payment
// @route   POST /api/payments/verify
// @access  Private
export const verifyPayment = asyncHandler(async (req, res) => {
  const { orderId, paymentIntentId } = req.body;
  if (!orderId || !paymentIntentId) {
    res.status(400);
    throw new Error("Order ID and Payment Intent ID are required");
  }

  const order = await Order.findById(orderId);
  if (!order) {
    res.status(404);
    throw new Error("Order not found");
  }

  if (order.paymentStatus === "paid") {
    return res.json({ success: true, message: "Order is already paid", order });
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

  if (paymentIntent.status === "succeeded") {
    order.paymentStatus = "paid";
    order.paymentId = paymentIntent.id;
    await order.save();

    await logTransaction(
      order.user,
      order.totalAmount,
      "payment",
      order.paymentMethod || "card",
      "completed",
      `Payment successful via Stripe for order #${order.orderNumber}`,
      order._id
    );

    triggerOrderConfirmationWhatsApp(order._id);
    enqueueShipmentBookingForOrder(order._id, { trigger: "stripe_verify_paid" }).catch(() => {});

    res.json({ success: true, message: "Payment verified successfully", order });
  } else {
    res.status(400);
    throw new Error("Payment not successful");
  }
});

// @desc    Stripe Webhook
// @route   POST /api/payments/webhook
// @access  Public
export const stripeWebhook = asyncHandler(async (req, res) => {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const sig = req.headers["stripe-signature"];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    // Note: express rawBody middleware needs to be configured in server.js for this to work
    event = stripe.webhooks.constructEvent(req.rawBody || req.body, sig, endpointSecret);
  } catch (err) {
    res.status(400).send(`Webhook Error: ${err.message}`);
    return;
  }

  if (event.type === "payment_intent.succeeded") {
    const paymentIntent = event.data.object;
    const orderId = paymentIntent.metadata.orderId;

    if (orderId) {
      const order = await Order.findById(orderId);
      if (order && order.paymentStatus !== "paid") {
        order.paymentStatus = "paid";
        order.paymentId = paymentIntent.id;
        await order.save();

        await logTransaction(
          order.user,
          order.totalAmount,
          "payment",
          order.paymentMethod || "card",
          "completed",
          `Payment successful via Stripe Webhook for order #${order.orderNumber}`,
          order._id
        );

        triggerOrderConfirmationWhatsApp(order._id);
        enqueueShipmentBookingForOrder(order._id, { trigger: "stripe_webhook_paid" }).catch(() => {});
      }
    }
  }

  res.json({ received: true });
});

// @desc    Pay Now for an existing unpaid order (Client)
// @route   POST /api/payments/pay-now/:id
// @access  Private
export const payNowOrder = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { paymentMethod = "card" } = req.body;

  const order = await Order.findById(id);
  if (!order) {
    res.status(404);
    throw new Error("Order not found");
  }

  if (order.user.toString() !== req.user._id.toString()) {
    res.status(403);
    throw new Error("Not authorized to pay for this order");
  }

  const wasPaid = order.paymentStatus === "paid";
  order.paymentStatus = "paid";
  order.paymentMethod = paymentMethod.toUpperCase();
  order.paymentId = `PAY-${Date.now()}`;
  await order.save();

  if (!wasPaid) {
    triggerOrderConfirmationWhatsApp(order._id);
    enqueueShipmentBookingForOrder(order._id, { trigger: "pay_now_paid" }).catch(() => {});
  }

  await logTransaction(
    req.user._id,
    order.totalAmount,
    "payment",
    order.paymentMethod,
    "completed",
    `Online payment completed via Pay Now for order #${order.orderNumber || order._id}`,
    order._id
  );

  res.json({
    success: true,
    message: "Payment completed successfully",
    order,
  });
});

