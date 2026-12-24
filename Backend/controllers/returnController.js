import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import Return from "../models/Return.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import Product from "../models/Product.js";
import Inventory from "../models/Inventory.js";
import { calculateStatus } from "./inventoryController.js";
import { restoreVariantAndInventoryStock } from "../services/stockService.js";
import { sendNotification } from "./notificationController.js";
import { emitToAdmin } from "../utils/socket.js";
import { notifyReturnRequested, notifyRefundUpdated } from "../services/realtimeService.js";
import { enqueueReturnShipmentBooking } from "../modules/shipping/skynet/queue/shipmentQueue.js";

const RETURN_SHIPMENT_POPULATE = {
  path: "shipment",
  select:
    "_id shipmentType internalReference awbNumber skynetReference serviceCode serviceName bookingStatus shipmentStatus collection.status collection.scheduledDate collection.referenceNumber lastTrackedAt deliveredAt trackingHistory",
};

// Helper to auto-seed returns from real orders if collection is empty
const seedDefaultReturnsIfEmpty = async () => {
  try {
    const count = await Return.countDocuments();
    if (count > 0) return;

    // Find real orders with products and users
    const orders = await Order.find({ "items.0": { $exists: true } })
      .populate("user")
      .populate("items.productId")
      .limit(6);

    if (!orders || orders.length === 0) return;

    const sampleStatuses = [
      {
        status: "pending",
        deliveryStatus: "Pickup Pending",
        reason: "Wrong color received - requested replacement or refund",
        condition: "new",
        refundMethod: "Original Payment Method",
        tracking: "TRK-RET-89211",
        adminNotes: "",
      },
      {
        status: "approved",
        deliveryStatus: "In Transit",
        reason: "Audio balance issue on right ear cup",
        condition: "used",
        refundMethod: "Original Payment Method",
        tracking: "TRK-RET-44023",
        adminNotes: "Approved for warehouse inspection.",
      },
      {
        status: "refunded",
        deliveryStatus: "Delivered to Warehouse",
        reason: "Unopened box - changed mind within 30 days",
        condition: "new",
        refundMethod: "Original Payment Method",
        tracking: "TRK-RET-10928",
        adminNotes: "Item inspected at warehouse in pristine condition. Refund issued.",
      },
      {
        status: "rejected",
        deliveryStatus: "N/A",
        reason: "Item shows signs of unauthorized modification / physical damage",
        condition: "damaged",
        refundMethod: "Original Payment Method",
        tracking: "",
        adminNotes: "Return rejected per warranty terms regarding physical damage.",
      },
    ];

    const seedDocs = [];

    for (let i = 0; i < orders.length; i++) {
      const order = orders[i];
      const template = sampleStatuses[i % sampleStatuses.length];
      const firstItem = order.items?.[0];
      if (!firstItem || !firstItem.productId) continue;

      const refundAmt = (firstItem.price || 0) * (firstItem.quantity || 1);

      seedDocs.push({
        orderId: order._id,
        userId: order.user?._id || order.user,
        items: [
          {
            productId: firstItem.productId?._id || firstItem.productId,
            quantity: firstItem.quantity || 1,
            reason: template.reason,
            condition: template.condition,
          },
        ],
        status: template.status,
        refundAmount: refundAmt,
        refundMethod: template.refundMethod,
        deliveryStatus: template.deliveryStatus,
        tracking: template.tracking,
        adminNotes: template.adminNotes,
        reason: template.reason,
      });
    }

    if (seedDocs.length > 0) {
      await Return.insertMany(seedDocs);
      console.log(`[Return Seeder] Successfully seeded ${seedDocs.length} returns from real orders.`);
    }
  } catch (err) {
    console.error("[Return Seeder Error]:", err.message);
  }
};

// @desc    Create a return request
// @route   POST /api/returns
// @access  Private
export const createReturn = asyncHandler(async (req, res) => {
  const {
    orderId,
    items,
    reason,
    refundMethod,
    type,
    isForce,
    tag,
    requestDate,
    amount,
    adminNotes,
    productName,
    productImage,
  } = req.body;

  if (!orderId) {
    res.status(400);
    throw new Error("Order identifier is required");
  }

  const isObjectId = mongoose.Types.ObjectId.isValid(orderId) && /^[0-9a-fA-F]{24}$/.test(String(orderId));
  const order = await Order.findOne(
    isObjectId
      ? { $or: [{ _id: orderId }, { orderNumber: String(orderId).toUpperCase() }] }
      : { orderNumber: String(orderId).toUpperCase() }
  );

  if (!order) {
    res.status(404);
    throw new Error(`Order not found with identifier "${orderId}"`);
  }

  if (order.user.toString() !== req.user._id.toString() && req.user.role !== "admin" && req.user.role !== "superadmin") {
    res.status(401);
    throw new Error("Not authorized to request return for this order");
  }

  // Calculate potential refund amount based on returned items
  let refundAmount = 0;
  const processedItems = [];

  if (items && Array.isArray(items)) {
    for (const retItem of items) {
      const orderItem = order.items.find(
        (i) =>
          i.productId?.toString() === retItem.productId?.toString() ||
          i._id?.toString() === retItem.productId?.toString() ||
          i.sku === retItem.productId
      );

      const qty = retItem.quantity || 1;
      const price = orderItem?.price || 0;
      refundAmount += price * qty;

      // Ensure valid productId reference for Return schema
      const prodId = orderItem?.productId || (mongoose.Types.ObjectId.isValid(retItem.productId) ? retItem.productId : order.items[0]?.productId);
      if (prodId) {
        processedItems.push({
          productId: prodId,
          variantId: orderItem?.variantId || retItem.variantId || null,
          sku: orderItem?.sku || retItem.sku || "",
          quantity: qty,
          reason: retItem.reason || reason || "Return requested",
          condition: retItem.condition || "used",
        });
      }
    }
  }

  if (processedItems.length === 0 && order.items.length > 0) {
    for (const oItem of order.items) {
      processedItems.push({
        productId: oItem.productId,
        variantId: oItem.variantId || null,
        sku: oItem.sku || "",
        quantity: oItem.quantity,
        reason: reason || "Return requested",
        condition: "used",
      });
      refundAmount += (oItem.price || 0) * oItem.quantity;
    }
  }

  const isForceReturn = Boolean(isForce || tag?.includes("Force") || type?.includes("Force"));
  // Customer return requests stay pending with NO courier tracking until verified and approved by an admin
  const trackingNumber = "";
  const returnTag = tag || (isForceReturn ? "Force Return / Refund" : (type === "Exchange" ? "Exchange" : ""));
  const returnType = type || (isForceReturn ? "Force Return / Refund" : "Return");
  const proofImages = Array.isArray(req.body.images) ? req.body.images : (Array.isArray(req.body.proofImages) ? req.body.proofImages : []);

  const returnReq = await Return.create({
    orderId: order._id,
    userId: order.user?._id || order.user || req.user._id,
    items: processedItems,
    reason: reason || items?.[0]?.reason || (isForceReturn ? "Force return initiated by administrator" : "Return / refund requested by customer"),
    refundAmount: Number(amount) || refundAmount || order.totalAmount || 0,
    refundMethod: refundMethod || "Original Payment Method",
    deliveryStatus: isForceReturn ? "Pickup Pending" : "N/A",
    tracking: trackingNumber,
    status: isForceReturn ? "approved" : "pending",
    type: returnType,
    isForce: isForceReturn,
    tag: returnTag,
    requestDate: requestDate ? new Date(requestDate) : new Date(),
    adminNotes: adminNotes || (isForceReturn ? "Transferred from Orders as Force Return / Refund" : ""),
    productName: productName || "",
    productImage: productImage || (proofImages.length > 0 ? proofImages[0] : ""),
    images: proofImages,
  });

  // Update order returnStatus and returnId
  try {
    order.returnId = returnReq._id;
    order.returnStatus = isForceReturn ? "approved" : (returnTag || "pending");
    if (isForceReturn) {
      order.isForceReturn = true;
      order.forceReturnType = type || "Force Return";
      order.forceReturnReason = reason || adminNotes || "Force action initiated by administrator";
      order.forceReturnAdminNotes = adminNotes || "";
      order.forceReturnDate = requestDate ? new Date(requestDate) : new Date();
      order.forceReturnInitiatedBy = req.user?.name || "Administrator";

      const actType = (type || "").toLowerCase();
      if (actType.includes("exchange")) {
        order.orderStatus = "exchange";
      } else if (actType.includes("refund")) {
        order.orderStatus = "refunded";
      } else {
        order.orderStatus = "returned";
      }
    }
    await order.save();

    // Restock returned items accurately to the exact variant & inventory (and mark isStockRestored to prevent double-restock)
    if (isForceReturn && Array.isArray(processedItems) && processedItems.length > 0 && !returnReq.isStockRestored) {
      try {
        for (const item of processedItems) {
          const qty = Number(item.quantity) || 1;
          await restoreVariantAndInventoryStock({
            productId: item.productId,
            variantId: item.variantId || null,
            sku: item.sku || "",
            qty,
            movementCategory: "customer_return",
            reason: `Force Return #${returnReq._id.toString().slice(-6).toUpperCase()} - stock returned`,
            referenceId: String(returnReq._id),
            adminUserId: req.user?._id || null,
            by: req.user?.name || "Admin User",
            isDamagedReturn: item.condition === "damaged",
          });
        }
        returnReq.isStockRestored = true;
        await returnReq.save();
      } catch (restockErr) {
        console.warn("Restock on force return notice:", restockErr);
      }
    }

    // Emit real-time order update so client orders page and admin reflect it instantly
    try {
      const { notifyOrderUpdated } = await import("../services/realtimeService.js");
      notifyOrderUpdated(order);
    } catch (_) {}

    // Send customer notification
    try {
      const { sendNotification } = await import("./notificationController.js");
      await sendNotification({
        user: order.user?._id || order.user,
        title: `Order #${order.orderNumber || order._id} - Admin Return Initiated`,
        message: `An administrator has initiated a ${order.forceReturnType || "Force Return"} for your order. Reason: ${order.forceReturnReason}`,
        type: "order_status",
        link: "/orders",
        metadata: { orderId: order._id, reason: order.forceReturnReason, isForceReturn: true }
      });
    } catch (_) {}
  } catch (ordErr) {
    console.error("Failed to set order returnStatus on createReturn:", ordErr);
  }

  // Notify admin users of new customer return request awaiting verification & approval
  if (!isForceReturn) {
    try {
      const adminUsers = await User.find({ role: { $in: ["admin", "superadmin"] } }).select("_id");
      for (const adm of adminUsers) {
        sendNotification(
          adm._id,
          "New Return Request (Verification Required)",
          `Return request submitted for order #${order.orderNumber || order._id}. Verify and approve before processing pickup.`,
          "return",
          "/returns"
        ).catch(() => {});
      }
    } catch (_) {}
  }

  // For force returns (initiated & approved by admin directly), enqueue UAE domestic SkyNet return pickup non-blockingly
  if (isForceReturn) {
    enqueueReturnShipmentBooking(returnReq._id, {
      trigger: "force_return_created",
      actor: req.user || null,
    }).catch(() => {});
  }

  const populated = await Return.findById(returnReq._id)
    .populate("userId", "name email phone")
    .populate("orderId")
    .populate("items.productId", "title images price SKU")
    .populate(RETURN_SHIPMENT_POPULATE);

  // Real-time synchronization event for return request
  notifyReturnRequested(populated);

  res.status(201).json(populated);
});

// @desc    Get user return requests
// @route   GET /api/returns/my
// @access  Private
export const getMyReturns = asyncHandler(async (req, res) => {
  await seedDefaultReturnsIfEmpty();

  const returns = await Return.find({ userId: req.user._id })
    .populate("orderId")
    .populate("items.productId", "title images price SKU")
    .populate(RETURN_SHIPMENT_POPULATE)
    .sort({ createdAt: -1 });

  res.json(returns);
});

// @desc    Get all return requests (Admin)
// @route   GET /api/returns/admin
// @access  Private/Admin
export const getAllReturns = asyncHandler(async (req, res) => {
  await seedDefaultReturnsIfEmpty();

  const returns = await Return.find()
    .populate("userId", "name email phone")
    .populate("orderId")
    .populate("items.productId", "title images price SKU")
    .populate(RETURN_SHIPMENT_POPULATE)
    .sort({ createdAt: -1 });

  res.json(returns);
});

// @desc    Update return status (Admin)
// @route   PUT /api/returns/:id/status
// @access  Private/Admin
export const updateReturnStatus = asyncHandler(async (req, res) => {
  const { status, refundAmount, refundMethod, deliveryStatus, tracking, adminNotes } = req.body;

  const returnReq = await Return.findById(req.params.id);
  if (!returnReq) {
    res.status(404);
    throw new Error("Return request not found");
  }

  const prevStatus = returnReq.status;
  // Require admin verification & approval before a pending return can be refunded
  if (status === "refunded" && prevStatus === "pending") {
    res.status(400);
    throw new Error("Return request must be verified and approved before issuing a refund.");
  }
  if (status) returnReq.status = status;
  if (status === "approved" && prevStatus !== "approved" && (!returnReq.deliveryStatus || returnReq.deliveryStatus === "N/A")) {
    returnReq.deliveryStatus = "Pickup Pending";
  }
  if (refundAmount !== undefined && refundAmount !== null) returnReq.refundAmount = Number(refundAmount);
  if (refundMethod) returnReq.refundMethod = refundMethod;
  if (deliveryStatus) returnReq.deliveryStatus = deliveryStatus;
  if (tracking !== undefined) returnReq.tracking = tracking;
  if (adminNotes !== undefined) {
    returnReq.adminNotes = adminNotes;
  } else if (status === "approved" && prevStatus !== "approved" && returnReq.dispute?.isDisputed) {
    returnReq.adminNotes = "Return dispute approved for processing.";
  }
  if (req.body.reason && status === "rejected") {
    returnReq.adminNotes = req.body.reason;
  }

  // Keep dispute.status strictly synchronized with return status updates
  if (returnReq.dispute?.isDisputed && status) {
    const normalizedStatus = String(status).toLowerCase();
    if (normalizedStatus === "approved" || normalizedStatus === "refunded") {
      returnReq.dispute.status = "approved";
    } else if (normalizedStatus === "rejected") {
      returnReq.dispute.status = "rejected";
    } else if (normalizedStatus === "pending") {
      returnReq.dispute.status = "pending";
    }
    returnReq.markModified("dispute");
  }

  await returnReq.save();

  // If return status changed, also sync Order returnStatus & paymentStatus
  const ordId = returnReq.orderId?._id || returnReq.orderId;
  if (ordId) {
    try {
      const orderUpdates = {};
      if (status) orderUpdates.returnStatus = status;
      if (status === "rejected") {
        orderUpdates.cancellationReason = adminNotes || req.body.reason || returnReq.adminNotes || "Return rejected by admin";
      }
      if (status === "refunded") {
        orderUpdates.paymentStatus = "refunded";
        orderUpdates.orderStatus = "refunded";
      }
      const updatedOrder = await Order.findByIdAndUpdate(ordId, orderUpdates, { new: true });
      if (updatedOrder) {
        try {
          const { notifyOrderUpdated } = await import("../services/realtimeService.js");
          notifyOrderUpdated(updatedOrder);
        } catch (_) {}
      }
    } catch (err) {
      console.warn("Failed to update Order on return status change:", err.message);
    }
  }

  // Notify customer if return status updated
  if (returnReq.userId) {
    try {
      const notifTitle = status === "rejected" ? "Return Request Rejected" : (status === "approved" ? "Return Approved" : `Return ${status}`);
      const notifMsg = status === "rejected"
        ? `Your return request was rejected: ${adminNotes || req.body.reason || "Please review return details."}`
        : `Your return request status has been updated to: ${status}`;
      sendNotification(returnReq.userId, notifTitle, notifMsg, "return", "/returns-refunds").catch(() => {});
    } catch (_) {}
  }

  // Restore exact variant & inventory stock ONLY ONCE when return is verified (approved or refunded)
  if ((status === "approved" || status === "refunded") && !returnReq.isStockRestored) {
    try {
      const orderDoc = ordId ? await Order.findById(ordId).lean() : null;
      for (const item of returnReq.items || []) {
        const qty = Number(item.quantity) || 1;
        const prodId = item.productId?._id || item.productId;
        if (prodId) {
          const matchedOrderLine = orderDoc?.items?.find(
            (oi) => String(oi.productId) === String(prodId) && (!item.sku || oi.sku === item.sku)
          );
          await restoreVariantAndInventoryStock({
            productId: prodId,
            variantId: item.variantId || matchedOrderLine?.variantId || null,
            sku: item.sku || matchedOrderLine?.sku || "",
            qty,
            movementCategory: "customer_return",
            reason: `Return #${returnReq._id.toString().slice(-6).toUpperCase()} ${status} - stock returned to inventory`,
            referenceId: String(returnReq._id),
            adminUserId: req.user?._id || null,
            by: req.user?.name || "Admin User",
            isDamagedReturn: item.condition === "damaged",
          });
        }
      }
      returnReq.isStockRestored = true;
      await returnReq.save();
    } catch (stockErr) {
      console.error("Failed to restore stock on return approval/refund:", stockErr);
    }
  }

  // When a return is newly approved, non-blockingly enqueue a UAE domestic SkyNet return pickup (EDOR)
  if (status === "approved" && prevStatus !== "approved") {
    enqueueReturnShipmentBooking(returnReq._id, {
      trigger: "admin_return_approved",
      actor: req.user || null,
    }).catch(() => {});
  }

  const updated = await Return.findById(returnReq._id)
    .populate("userId", "name email phone")
    .populate("orderId")
    .populate("items.productId", "title images price SKU")
    .populate(RETURN_SHIPMENT_POPULATE);

  // Real-time synchronization event for return/refund status update
  notifyRefundUpdated(updated);

  res.json(updated);
});

// @desc    Track return by ID, tracking number, or order ID (Public)
// @route   GET /api/returns/track/:query
// @access  Public
export const trackReturn = asyncHandler(async (req, res) => {
  await seedDefaultReturnsIfEmpty();

  const rawQuery = (req.params.query || req.query.query || req.query.q || req.query.track || "").trim();
  if (!rawQuery) {
    res.status(400);
    throw new Error("Tracking or Order ID query is required");
  }

  // Clean common prefixes: RET-, ORD-, #
  const cleaned = rawQuery.replace(/^(RET-|ORD-|#)/i, "").trim();

  let match = null;

  // 1. Direct MongoDB ID match
  if (mongoose.Types.ObjectId.isValid(cleaned)) {
    match = await Return.findOne({
      $or: [{ _id: cleaned }, { orderId: cleaned }],
    })
      .populate("userId", "name email")
      .populate("orderId")
      .populate("items.productId", "title images price")
      .populate(RETURN_SHIPMENT_POPULATE);
  }

  // 2. Match by Order Number
  if (!match) {
    const matchedOrder = await Order.findOne({
      $or: [
        { orderNumber: rawQuery.toUpperCase() },
        { orderNumber: `ORD-${cleaned.toUpperCase()}` },
        { orderNumber: new RegExp(cleaned, "i") },
      ],
    });
    if (matchedOrder) {
      match = await Return.findOne({ orderId: matchedOrder._id })
        .populate("userId", "name email")
        .populate("orderId")
        .populate("items.productId", "title images price")
        .populate(RETURN_SHIPMENT_POPULATE);
    }
  }

  // 3. Tracking number match
  if (!match) {
    match = await Return.findOne({
      tracking: { $regex: new RegExp(rawQuery, "i") },
    })
      .populate("userId", "name email")
      .populate("orderId")
      .populate("items.productId", "title images price")
      .populate(RETURN_SHIPMENT_POPULATE);
  }

  // 4. Fallback: Search all returns by ending substring of _id, orderId._id, or orderId.orderNumber
  if (!match) {
    const all = await Return.find()
      .populate("userId", "name email")
      .populate("orderId")
      .populate("items.productId", "title images price")
      .populate(RETURN_SHIPMENT_POPULATE);

    match = all.find((r) => {
      const retIdStr = r._id.toString().toUpperCase();
      const ordIdStr = (r.orderId?._id || r.orderId || "").toString().toUpperCase();
      const ordNumStr = (r.orderId?.orderNumber || "").toUpperCase();
      const trkStr = (r.tracking || "").toUpperCase();
      const qUpper = cleaned.toUpperCase();
      return (
        retIdStr.endsWith(qUpper) ||
        ordIdStr.endsWith(qUpper) ||
        ordNumStr.includes(qUpper) ||
        retIdStr.includes(qUpper) ||
        ordIdStr.includes(qUpper) ||
        trkStr.includes(qUpper)
      );
    });
  }

  if (!match) {
    res.status(404);
    throw new Error(`No return request found for "${rawQuery}"`);
  }

  // Mask sensitive user email for public tracking
  const safeData = match.toObject();
  if (safeData.userId && safeData.userId.email) {
    const [namePart, domain] = safeData.userId.email.split("@");
    const maskedName = namePart.length > 2 ? namePart[0] + "***" + namePart.slice(-1) : namePart[0] + "***";
    safeData.userId.email = `${maskedName}@${domain || "example.com"}`;
  }

  res.json(safeData);
});

// @desc    Submit a dispute for a rejected return
// @route   POST /api/returns/:id/dispute
// @access  Private
export const submitReturnDispute = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason, details, images } = req.body;

  if (!images || !Array.isArray(images) || images.length === 0) {
    res.status(400);
    throw new Error("At least one proof image is mandatory to submit a dispute");
  }

  if (!reason || !reason.trim()) {
    res.status(400);
    throw new Error("Dispute reason is required");
  }

  const returnReq = await Return.findById(id).populate("orderId");
  if (!returnReq) {
    res.status(404);
    throw new Error("Return request not found");
  }

  returnReq.dispute = {
    isDisputed: true,
    reason: reason.trim(),
    details: details || "",
    images: images || [],
    status: "pending",
    createdAt: new Date(),
  };
  returnReq.status = "pending"; // reopen under review for admin
  returnReq.tag = "Disputed Return";
  if (images && images.length > 0) {
    returnReq.images = Array.from(new Set([...(returnReq.images || []), ...images]));
    if (!returnReq.productImage) {
      returnReq.productImage = images[0];
    }
  }
  await returnReq.save();

  // Sync order returnStatus to disputed/pending and broadcast real-time update
  try {
    const ordId = returnReq.orderId?._id || returnReq.orderId;
    if (ordId) {
      await Order.findByIdAndUpdate(ordId, { returnStatus: "pending" });
    }
  } catch (_) {}

  const populatedReturn = await Return.findById(returnReq._id)
    .populate("userId", "name email phone")
    .populate("orderId")
    .populate("items.productId", "title images price SKU");

  try {
    notifyRefundUpdated(populatedReturn || returnReq);
  } catch (_) {}

  try {
    const adminUsers = await User.find({ role: { $in: ["admin", "superadmin"] } }).select("_id");
    for (const adm of adminUsers) {
      sendNotification(
        adm._id,
        "Return Dispute Submitted",
        `Dispute submitted for return #${returnReq._id.toString().slice(-6).toUpperCase()}: ${reason}`,
        "return",
        "/returns"
      ).catch(() => {});
    }
    emitToAdmin("return_disputed", {
      returnId: returnReq._id,
      reason,
      images,
    });
  } catch (_) {}

  res.json({
    success: true,
    message: "Dispute submitted successfully",
    data: populatedReturn || returnReq,
  });
});

