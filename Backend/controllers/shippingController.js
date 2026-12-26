import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import Shipment from "../models/Shipment.js";
import Order from "../models/Order.js";
import Return from "../models/Return.js";
import Setting from "../models/Setting.js";
import Cart from "../models/Cart.js";
import Product from "../models/Product.js";
import { resolveCheckoutShipping } from "../services/checkoutShippingService.js";
import {
  SKYNET_SETTINGS_KEY,
  DEFAULT_DB_SETTINGS,
  UAE_COUNTRY_CODE,
  UAE_COUNTRY_NAME,
  UAE_DOMESTIC_SERVICE_CODE_SET,
  getSanitizedSkyNetSettings,
  getSkyNetRuntimeConfig,
  getServiceTypeName,
  invalidateSkyNetConfigCache,
} from "../modules/shipping/skynet/client/endpoint.config.js";
import { probeSkyNetEndpointsHealth } from "../modules/shipping/skynet/client/soap.client.js";
import { fetchDomesticUaeRates } from "../modules/shipping/skynet/services/rate.service.js";
import {
  ensureShipmentForOrder,
  ensureShipmentForReturn,
  findReturnByIdOrCode,
  executeSkyNetShipmentBooking,
  reconcileShipmentWithSkyNet,
  cancelSkyNetShipment,
} from "../modules/shipping/skynet/services/shipment.service.js";
import { syncShipmentTracking } from "../modules/shipping/skynet/services/tracking.service.js";
import { fetchStoredLabelStream } from "../modules/shipping/skynet/services/label.service.js";
import { bookShipmentCollection } from "../modules/shipping/skynet/services/collection.service.js";
import {
  enqueueShipmentBookingForOrder,
  enqueueReturnShipmentBooking,
  getQueueMonitoringStats,
} from "../modules/shipping/skynet/queue/shipmentQueue.js";
import {
  validateDomesticUaeShipmentData,
  resolveIsoCountryCode,
  UAE_ONLY_ERROR_MESSAGE,
} from "../modules/shipping/skynet/utils/validation.js";
import { toSafeClientError } from "../modules/shipping/skynet/utils/error.handler.js";

const sendShippingError = (res, err) => {
  const safe = toSafeClientError(err);
  const status = err?.statusCode && Number.isInteger(err.statusCode) ? err.statusCode : 500;
  return res.status(status).json({
    success: false,
    message: safe.message,
    error: safe,
  });
};

// ─────────────────────────────────────────────────────────────────
// ADMIN: LIST SHIPMENTS + DASHBOARD KPI SUMMARY
// GET /api/admin/shipping/shipments
// ─────────────────────────────────────────────────────────────────
export const getAdminShipments = asyncHandler(async (req, res) => {
  const {
    search = "",
    status = "",
    destination = "",
    shipmentType = "",
    dateFrom = "",
    dateTo = "",
    page = 1,
    limit = 20,
  } = req.query;

  const filter = {};
  if (status && status !== "all" && status !== "All") {
    filter.shipmentStatus = status;
  }
  if (shipmentType && ["outbound", "return"].includes(String(shipmentType).toLowerCase())) {
    const normalizedType = String(shipmentType).toLowerCase();
    if (normalizedType === "outbound") {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [{ shipmentType: "outbound" }, { shipmentType: { $exists: false } }],
      });
    } else {
      filter.shipmentType = "return";
    }
  }
  if (destination && destination !== "all" && destination !== "All") {
    const destClean = String(destination).trim();
    const rx = new RegExp(destClean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [
        { "receiver.city": rx },
        { "sender.city": rx },
        { "receiver.countryCode": destClean.toUpperCase() },
        { "receiver.country": rx },
      ],
    });
  }
  if (dateFrom || dateTo) {
    filter.createdAt = {};
    if (dateFrom) {
      const d = new Date(dateFrom);
      if (!Number.isNaN(d.getTime())) filter.createdAt.$gte = d;
    }
    if (dateTo) {
      const d = new Date(dateTo);
      if (!Number.isNaN(d.getTime())) {
        d.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = d;
      }
    }
  }
  if (search && String(search).trim()) {
    const q = String(search).trim();
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const orList = [
      { orderNumber: rx },
      { awbNumber: rx },
      { skynetReference: rx },
      { internalReference: rx },
      { "receiver.contactName": rx },
      { "receiver.email": rx },
      { "receiver.city": rx },
      { "sender.contactName": rx },
      { "sender.city": rx },
    ];
    if (mongoose.Types.ObjectId.isValid(q)) {
      orList.push(
        { order: new mongoose.Types.ObjectId(q) },
        { returnOrder: new mongoose.Types.ObjectId(q) },
        { _id: new mongoose.Types.ObjectId(q) }
      );
    }
    filter.$and = filter.$and || [];
    filter.$and.push({ $or: orList });
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [shipments, total, statusCountsAgg, typeCountsAgg, distinctCities] = await Promise.all([
    Shipment.find(filter)
      .populate(
        "order",
        "orderNumber invoiceNumber items totalAmount taxRate taxAmount deliveryCharge shippingCharge actualShippingCharge shippingCustomerPercentage shippingSubsidyAmount codFee couponDiscount productReferralDiscount discountAmount referralDiscount pointsUsed paymentMethod paymentStatus orderStatus createdAt"
      )
      .populate("returnOrder", "_id status deliveryStatus reason refundAmount createdAt")
      .populate("customer", "name email phone")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Shipment.countDocuments(filter),
    Shipment.aggregate([{ $group: { _id: "$shipmentStatus", count: { $sum: 1 } } }]),
    Shipment.aggregate([{ $group: { _id: { $ifNull: ["$shipmentType", "outbound"] }, count: { $sum: 1 } } }]),
    Shipment.distinct("receiver.city", { "receiver.city": { $ne: "" } }),
  ]);

  const byStatus = {};
  let totalAll = 0;
  for (const row of statusCountsAgg) {
    byStatus[row._id] = row.count;
    totalAll += row.count;
  }

  const byType = { outbound: 0, return: 0 };
  for (const row of typeCountsAgg) {
    if (row._id === "return") byType.return = row.count;
    else byType.outbound += row.count;
  }

  const summary = {
    totalShipments: totalAll,
    outboundShipments: byType.outbound,
    returnShipments: byType.return,
    pending: (byStatus["Pending"] || 0) + (byStatus["Booking Processing"] || 0),
    booked: (byStatus["Booked"] || 0) + (byStatus["Collection Scheduled"] || 0),
    bookingFailed: byStatus["Booking Failed"] || 0,
    bookingUnknown: byStatus["Booking Unknown"] || 0,
    inTransit:
      (byStatus["Picked Up"] || 0) +
      (byStatus["In Transit"] || 0) +
      (byStatus["Customs Clearance"] || 0) +
      (byStatus["Out for Delivery"] || 0),
    delivered: byStatus["Delivered"] || 0,
    exceptions: (byStatus["Delivery Exception"] || 0) + (byStatus["Returned"] || 0),
    cancelled: byStatus["Cancelled"] || 0,
    byStatus,
  };

  res.json({
    success: true,
    summary,
    destinations: (distinctCities || []).filter(Boolean).sort(),
    shipments,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: CREATE / ENQUEUE SHIPMENT FOR AN ORDER
// POST /api/admin/shipping/shipments/from-order/:orderId
// ─────────────────────────────────────────────────────────────────
export const createOrEnqueueOrderShipment = asyncHandler(async (req, res) => {
  try {
    const { orderId } = req.params;
    const { executeNow = false } = req.body || {};
    const { shipment, created } = await ensureShipmentForOrder(orderId, { actor: req.user });

    if (executeNow) {
      const bookingRes = await executeSkyNetShipmentBooking(shipment._id, { actor: req.user });
      return res.status(created ? 201 : 200).json({
        success: true,
        created,
        shipment: bookingRes.shipment,
      });
    }

    const qRes = await enqueueShipmentBookingForOrder(shipment.order, {
      trigger: "admin_manual_enqueue",
      force: true,
      actor: req.user,
    });

    res.status(created ? 201 : 200).json({
      success: true,
      created,
      enqueued: Boolean(qRes.enqueued),
      queueReason: qRes.reason || "",
      shipment: qRes.shipment || shipment,
    });
  } catch (err) {
    return sendShippingError(res, err);
  }
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: CREATE / ENQUEUE RETURN PICKUP SHIPMENT FOR A RETURN ORDER
// POST /api/admin/shipping/shipments/from-return/:returnId
// ─────────────────────────────────────────────────────────────────
export const createOrEnqueueReturnShipment = asyncHandler(async (req, res) => {
  try {
    const { returnId } = req.params;
    const { executeNow = false } = req.body || {};
    const { shipment, created, returnDoc } = await ensureShipmentForReturn(returnId, { actor: req.user });

    if (executeNow) {
      const bookingRes = await executeSkyNetShipmentBooking(shipment._id, { actor: req.user });
      return res.status(created ? 201 : 200).json({
        success: true,
        created,
        booked: bookingRes.shipment?.bookingStatus === "booked",
        shipment: bookingRes.shipment,
      });
    }

    const qRes = await enqueueReturnShipmentBooking(returnDoc._id, {
      trigger: "admin_manual_return_enqueue",
      force: true,
      actor: req.user,
    });

    res.status(created ? 201 : 200).json({
      success: true,
      created,
      enqueued: Boolean(qRes.enqueued),
      queueReason: qRes.reason || "",
      shipment: qRes.shipment || shipment,
    });
  } catch (err) {
    return sendShippingError(res, err);
  }
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: SHIPMENT DETAIL
// GET /api/admin/shipping/shipments/:id
// ─────────────────────────────────────────────────────────────────
export const getAdminShipmentById = asyncHandler(async (req, res) => {
  const shipment = await Shipment.findById(req.params.id)
    .populate("order")
    .populate("returnOrder")
    .populate("customer", "name email phone")
    .lean();

  if (!shipment) {
    return res.status(404).json({ success: false, message: "Shipment not found" });
  }
  res.json({ success: true, shipment });
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: UPDATE CUSTOMS / PACKAGE / RECEIVER DETAILS FOR FLAGGED SHIPMENTS
// PUT /api/admin/shipping/shipments/:id/customs
// ─────────────────────────────────────────────────────────────────
export const updateShipmentCustomsAndPackages = asyncHandler(async (req, res) => {
  const shipment = await Shipment.findById(req.params.id);
  if (!shipment) {
    return res.status(404).json({ success: false, message: "Shipment not found" });
  }
  if (shipment.bookingStatus === "booked") {
    return res.status(400).json({
      success: false,
      message: "Cannot modify customs/package details after shipment is already booked with SkyNet.",
    });
  }

  const { sender, receiver, packages, customs, serviceCode } = req.body || {};
  if (sender && typeof sender === "object") {
    shipment.sender = {
      ...shipment.sender.toObject(),
      ...sender,
      country: UAE_COUNTRY_NAME,
      countryCode: UAE_COUNTRY_CODE,
    };
  }
  if (receiver && typeof receiver === "object") {
    const resolvedRecvCode = resolveIsoCountryCode(
      receiver.countryCode || shipment.receiver.countryCode || UAE_COUNTRY_CODE,
      receiver.country || shipment.receiver.country || UAE_COUNTRY_NAME
    );
    shipment.receiver = {
      ...shipment.receiver.toObject(),
      ...receiver,
      country: resolvedRecvCode === UAE_COUNTRY_CODE ? UAE_COUNTRY_NAME : String(receiver.country || shipment.receiver.country || ""),
      countryCode: resolvedRecvCode,
    };
  }
  if (Array.isArray(packages) && packages.length > 0) {
    shipment.packages = packages.map((p) => ({
      weightKg: Number(p.weightKg) || 0,
      lengthCm: p.lengthCm != null && p.lengthCm !== "" ? Number(p.lengthCm) : null,
      widthCm: p.widthCm != null && p.widthCm !== "" ? Number(p.widthCm) : null,
      heightCm: p.heightCm != null && p.heightCm !== "" ? Number(p.heightCm) : null,
      description: String(p.description || "").trim(),
      fragile: Boolean(p.fragile),
      packageSize: String(p.packageSize || "").trim(),
    }));
    shipment.packageCount = shipment.packages.length;
    shipment.totalWeightKg = Number(
      shipment.packages.reduce((s, p) => s + Number(p.weightKg || 0), 0).toFixed(4)
    );
  }
  if (customs && typeof customs === "object") {
    const existing = shipment.customs.toObject ? shipment.customs.toObject() : { ...shipment.customs };
    shipment.customs = {
      ...existing,
      ...customs,
      incoterms: String(customs.incoterms || existing.incoterms || "DAP").trim().toUpperCase(),
      currency: String(customs.currency || existing.currency || "AED").trim().toUpperCase(),
      items: Array.isArray(customs.items)
        ? customs.items.map((it) => ({
            productId: it.productId || null,
            sku: String(it.sku || "").trim(),
            description: String(it.description || "").trim(),
            quantity: Math.max(1, Number(it.quantity) || 1),
            unitValue: Math.max(0, Number(it.unitValue) || 0),
            totalValue: Number((Math.max(1, Number(it.quantity) || 1) * Math.max(0, Number(it.unitValue) || 0)).toFixed(2)),
            hsCode: String(it.hsCode || "").trim(),
            countryOfOrigin: resolveIsoCountryCode(it.countryOfOrigin, it.countryOfOrigin),
            weightKg: Math.max(0, Number(it.weightKg) || 0),
          }))
        : existing.items,
    };
  }
  if (serviceCode !== undefined) {
    const normalizedServiceCode = String(serviceCode || "").trim().toUpperCase();
    shipment.serviceCode = normalizedServiceCode;
    shipment.serviceName = getServiceTypeName(normalizedServiceCode) || normalizedServiceCode;
  }

  const validation = validateDomesticUaeShipmentData({
    sender: shipment.sender,
    receiver: shipment.receiver,
    packages: shipment.packages,
  });

  shipment.customs.isValid = validation.valid;
  shipment.customs.missingFields = validation.missingFields;
  if (validation.valid && shipment.bookingStatus === "failed") {
    shipment.bookingStatus = "pending";
    shipment.shipmentStatus = "Pending";
  }

  shipment.auditLog.push({
    action: "customs_packages_updated",
    actorId: req.user?._id || null,
    actorName: req.user?.name || "Admin",
    actorRole: req.user?.role || "admin",
    reason: validation.valid
      ? "Updated customs/package fields; validation passed"
      : `Updated customs/package fields; remaining issues: ${validation.missingFields.length}`,
    metadata: { valid: validation.valid, missingFields: validation.missingFields },
  });

  await shipment.save();
  res.json({ success: true, validation, shipment });
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: TRACKING
// GET /api/admin/shipping/shipments/:id/tracking
// ─────────────────────────────────────────────────────────────────
export const getAdminShipmentTracking = asyncHandler(async (req, res) => {
  try {
    const refresh = String(req.query.refresh || "").toLowerCase() === "true";
    if (refresh) {
      const result = await syncShipmentTracking(req.params.id);
      return res.json({
        success: true,
        refreshed: true,
        addedCount: result.addedCount,
        shipmentStatus: result.shipment.shipmentStatus,
        awbNumber: result.shipment.awbNumber,
        estimatedDeliveryAt: result.shipment.estimatedDeliveryAt,
        lastTrackedAt: result.shipment.lastTrackedAt,
        trackingHistory: result.shipment.trackingHistory,
      });
    }

    const shipment = await Shipment.findById(req.params.id)
      .select("orderNumber awbNumber skynetReference bookingStatus shipmentStatus estimatedDeliveryAt lastTrackedAt trackingHistory")
      .lean();
    if (!shipment) {
      return res.status(404).json({ success: false, message: "Shipment not found" });
    }
    res.json({ success: true, refreshed: false, ...shipment });
  } catch (err) {
    return sendShippingError(res, err);
  }
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: DOWNLOAD OFFICIAL LABEL
// GET /api/admin/shipping/shipments/:id/label
// ─────────────────────────────────────────────────────────────────
export const downloadAdminShipmentLabel = asyncHandler(async (req, res) => {
  try {
    const shipment = await Shipment.findById(req.params.id).lean();
    if (!shipment) {
      return res.status(404).json({ success: false, message: "Shipment not found" });
    }

    const labelPayload = await fetchStoredLabelStream(shipment);
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition, Content-Type");
    res.setHeader("Content-Type", labelPayload.mimeType);
    res.setHeader(
      "Content-Disposition",
      `${req.query.inline === "true" ? "inline" : "attachment"}; filename="${labelPayload.filename}"`
    );

    if (labelPayload.stream) {
      return labelPayload.stream.pipe(res);
    }
    return res.send(labelPayload.buffer);
  } catch (err) {
    return sendShippingError(res, err);
  }
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: MANUAL RETRY (ONLY ELIGIBLE FAILED/PENDING — BLOCKS UNKNOWN!)
// POST /api/admin/shipping/shipments/:id/retry
// ─────────────────────────────────────────────────────────────────
export const retryAdminShipment = asyncHandler(async (req, res) => {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      return res.status(404).json({ success: false, message: "Shipment not found" });
    }
    if (shipment.bookingStatus === "unknown") {
      return res.status(409).json({
        success: false,
        message:
          "Cannot retry a shipment in Booking Unknown state. Run Reconcile first to verify whether SkyNet already created an AWB.",
      });
    }
    if (!["pending", "failed"].includes(shipment.bookingStatus)) {
      return res.status(400).json({
        success: false,
        message: `Manual retry is only allowed for Pending or Booking Failed shipments (current: ${shipment.shipmentStatus}).`,
      });
    }

    shipment.auditLog.push({
      action: "manual_retry_requested",
      actorId: req.user?._id || null,
      actorName: req.user?.name || "Admin",
      actorRole: req.user?.role || "admin",
      reason: String(req.body?.reason || "Manual retry triggered by admin").trim(),
    });
    await shipment.save();

    const result = await executeSkyNetShipmentBooking(shipment._id, { actor: req.user });
    res.json({ success: true, shipment: result.shipment });
  } catch (err) {
    return sendShippingError(res, err);
  }
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: RECONCILE UNCERTAIN BOOKING
// POST /api/admin/shipping/shipments/:id/reconcile
// ─────────────────────────────────────────────────────────────────
export const reconcileAdminShipment = asyncHandler(async (req, res) => {
  try {
    const result = await reconcileShipmentWithSkyNet(req.params.id, { actor: req.user });
    res.json({
      success: true,
      reconciled: result.reconciled,
      foundAtProvider: result.foundAtProvider,
      shipment: result.shipment,
    });
  } catch (err) {
    return sendShippingError(res, err);
  }
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: BOOK COLLECTION
// POST /api/admin/shipping/shipments/:id/collection
// ─────────────────────────────────────────────────────────────────
export const bookAdminShipmentCollection = asyncHandler(async (req, res) => {
  try {
    const { scheduledDate, timeWindow = "", packageCount = null, collectionAddress = null } = req.body || {};
    const shipment = await bookShipmentCollection({
      shipmentId: req.params.id,
      scheduledDate,
      timeWindow,
      packageCount,
      collectionAddress,
      actor: req.user,
    });
    res.json({ success: true, shipment });
  } catch (err) {
    return sendShippingError(res, err);
  }
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: CANCEL SHIPMENT (AUDITED)
// POST /api/admin/shipping/shipments/:id/cancel
// ─────────────────────────────────────────────────────────────────
export const cancelAdminShipment = asyncHandler(async (req, res) => {
  try {
    const reason = String(req.body?.reason || "Cancelled by administrator").trim();
    const result = await cancelSkyNetShipment(req.params.id, {
      reason,
      actor: req.user,
      triggeredBy: "admin",
    });

    const carrierStatus = result.carrierCancellationStatus || result.shipment?.cancellation?.carrierCancellationStatus;
    const message =
      carrierStatus === "cancelled_at_carrier"
        ? "Shipment cancelled in NAASHYOL and at SkyNet automatically."
        : carrierStatus === "carrier_notified_email"
          ? "Shipment cancelled in NAASHYOL and SkyNet operations was automatically emailed to void the AWB."
          : carrierStatus === "manual_void_required"
            ? "Shipment marked Cancelled in NAASHYOL. SkyNet FFDX v12 SOAP has no remote void operation — please void this AWB in SkyNet GETOnline."
            : "Shipment cancelled cleanly before SkyNet AWB booking.";

    res.json({
      success: true,
      message,
      carrierCancellationStatus: carrierStatus,
      shipment: result.shipment,
    });
  } catch (err) {
    return sendShippingError(res, err);
  }
});

// ─────────────────────────────────────────────────────────────────
// ADMIN / CUSTOMER: UAE DOMESTIC RATE CALCULATION (SkyNet DownloadPrice)
// POST /api/admin/shipping/rates  |  POST /api/shipping/rates
// ─────────────────────────────────────────────────────────────────
export const calculateInternationalRates = asyncHandler(async (req, res) => {
  try {
    const result = await fetchDomesticUaeRates(req.body || {});
    res.json({ success: true, ...result });
  } catch (err) {
    return sendShippingError(res, err);
  }
});

// ─────────────────────────────────────────────────────────────────
// CUSTOMER: CHECKOUT LIVE SHIPPING RATE QUOTE (SkyNet + Free Threshold)
// POST /api/shipping/checkout-quote
// ─────────────────────────────────────────────────────────────────
export const getCheckoutShippingQuote = asyncHandler(async (req, res) => {
  const {
    destinationCountryCode = "",
    destinationCountry = "",
    destinationCity = "",
    destinationState = "",
    destinationPostalCode = "",
    subtotal: bodySubtotal,
  } = req.body || {};

  const cart = await Cart.findOne({ user: req.user._id }).populate("items.product");
  const cartItems = [];
  let itemsSubtotal = 0;

  if (cart && Array.isArray(cart.items) && cart.items.length > 0) {
    for (const line of cart.items) {
      if (!line.product) continue;
      const product =
        typeof line.product === "object" && line.product._id
          ? line.product
          : await Product.findById(line.product);
      if (!product || product.isActive === false) continue;

      const variant =
        (line.variantId && product.variants?.id?.(line.variantId)) ||
        product.variants?.find((v) => v.sku === line.sku) ||
        product.variants?.[0];
      if (!variant || variant.isActive === false) continue;

      const qty = Math.min(Number(line.quantity) || 1, Number(variant.currentStock) || Number(line.quantity) || 1);
      if (qty < 1) continue;

      itemsSubtotal += (Number(variant.sellingPrice) || 0) * qty;
      cartItems.push({
        quantity: qty,
        product,
        variant,
      });
    }
  } else if (Number(bodySubtotal) > 0) {
    itemsSubtotal = Number(bodySubtotal);
  }

  const quote = await resolveCheckoutShipping({
    itemsSubtotal,
    cartItems,
    destinationCountryCode,
    destinationCountry,
    destinationCity,
    destinationState,
    destinationPostalCode,
  });

  if (quote.unsupportedCountry) {
    return res.status(400).json({
      success: false,
      message: quote.error || UAE_ONLY_ERROR_MESSAGE,
      itemsSubtotal: Math.round(itemsSubtotal * 100) / 100,
      ...quote,
    });
  }

  // Strictly hide internal shipping percentage / carrier subsidy fields from client-side responses
  const {
    actualShippingFee: _hideActual,
    customerShippingPercentage: _hidePct,
    shippingSubsidyAmount: _hideSubsidy,
    ...publicQuote
  } = quote;

  res.json({
    success: true,
    itemsSubtotal: Math.round(itemsSubtotal * 100) / 100,
    ...publicQuote,
  });
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: QUEUE MONITORING
// GET /api/admin/shipping/queue
// ─────────────────────────────────────────────────────────────────
export const getAdminShippingQueue = asyncHandler(async (req, res) => {
  const stats = await getQueueMonitoringStats();
  res.json({ success: true, ...stats });
});

// ─────────────────────────────────────────────────────────────────
// ADMIN: SKYNET SETTINGS & LIVE HEALTH CHECK (ZERO SECRETS EXPOSED)
// GET /api/admin/shipping/skynet/settings
// PUT /api/admin/shipping/skynet/settings
// GET /api/admin/shipping/skynet/health
// ─────────────────────────────────────────────────────────────────
export const getAdminSkyNetSettings = asyncHandler(async (req, res) => {
  const settings = await getSanitizedSkyNetSettings();
  res.json({ success: true, settings });
});

export const updateAdminSkyNetSettings = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const existingDoc = await Setting.findOne({ key: SKYNET_SETTINGS_KEY }).lean();
  const prev = existingDoc?.value && typeof existingDoc.value === "object" ? existingDoc.value : {};

  // Strictly whitelist ONLY non-secret configuration fields (credentials stay env-only!)
  const nextValue = {
    ...DEFAULT_DB_SETTINGS,
    ...prev,
    ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
    ...(body.autoBookingEnabled !== undefined ? { autoBookingEnabled: Boolean(body.autoBookingEnabled) } : {}),
    ...(body.environment !== undefined
      ? { environment: body.environment === "production" ? "production" : "sandbox" }
      : {}),
    ...(body.apiVersion !== undefined ? { apiVersion: String(body.apiVersion || "").trim() } : {}),
    ...(body.customerServiceUrl !== undefined
      ? { customerServiceUrl: String(body.customerServiceUrl || "").trim() }
      : {}),
    ...(body.ffdxServiceUrl !== undefined ? { ffdxServiceUrl: String(body.ffdxServiceUrl || "").trim() } : {}),
    ...(body.defaultServiceCode !== undefined
      ? {
          defaultServiceCode: UAE_DOMESTIC_SERVICE_CODE_SET.has(
            String(body.defaultServiceCode || "").trim().toUpperCase()
          )
            ? String(body.defaultServiceCode).trim().toUpperCase()
            : "EDO",
        }
      : {}),
    ...(body.defaultReturnServiceCode !== undefined
      ? {
          defaultReturnServiceCode: UAE_DOMESTIC_SERVICE_CODE_SET.has(
            String(body.defaultReturnServiceCode || "").trim().toUpperCase()
          )
            ? String(body.defaultReturnServiceCode).trim().toUpperCase()
            : "EDOR",
        }
      : {}),
    ...(body.defaultIncoterms !== undefined
      ? { defaultIncoterms: String(body.defaultIncoterms || "DAP").trim().toUpperCase() }
      : {}),
    ...(body.defaultCurrency !== undefined
      ? { defaultCurrency: String(body.defaultCurrency || "AED").trim().toUpperCase() }
      : {}),
    ...(body.levelConfirm !== undefined ? { levelConfirm: String(body.levelConfirm || "Summary").trim() } : {}),
    ...(body.xmlSchemaVerified !== undefined ? { xmlSchemaVerified: Boolean(body.xmlSchemaVerified) } : {}),
    ...(body.trackingPollIntervalMinutes !== undefined
      ? { trackingPollIntervalMinutes: Math.max(5, Number(body.trackingPollIntervalMinutes) || 30) }
      : {}),
    // Strictly UAE domestic-only
    supportedDestinationCountries: [UAE_COUNTRY_CODE],
    sender: {
      ...DEFAULT_DB_SETTINGS.sender,
      ...(prev.sender || {}),
      ...(body.sender && typeof body.sender === "object" ? body.sender : {}),
      country: UAE_COUNTRY_NAME,
      countryCode: UAE_COUNTRY_CODE,
    },
  };

  await Setting.findOneAndUpdate(
    { key: SKYNET_SETTINGS_KEY },
    {
      $set: {
        value: nextValue,
        group: "shipping",
        description: "SkyNet Worldwide Express (FFDX) non-secret shipping settings",
      },
    },
    { upsert: true, new: true }
  );

  invalidateSkyNetConfigCache();
  const sanitized = await getSanitizedSkyNetSettings();
  res.json({ success: true, message: "SkyNet shipping settings saved", settings: sanitized });
});

export const getAdminSkyNetHealth = asyncHandler(async (req, res) => {
  const health = await probeSkyNetEndpointsHealth();
  res.json({ success: true, health });
});

// ─────────────────────────────────────────────────────────────────
// CUSTOMER: PRIVACY-PROTECTED SHIPMENT TRACKING
// GET /api/shipping/orders/:orderId/tracking
// ─────────────────────────────────────────────────────────────────
export const getCustomerOrderShipmentTracking = asyncHandler(async (req, res) => {
  const rawParam = String(req.params.orderId || "").trim().replace(/^#+/, "");
  if (!rawParam) {
    return res.status(400).json({ success: false, message: "Order identifier is required" });
  }

  const escaped = rawParam.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let order = null;
  if (mongoose.Types.ObjectId.isValid(rawParam)) {
    order = await Order.findById(rawParam).select("_id user orderNumber orderStatus carrier trackingNumber estimatedDelivery shipment shipmentStatus").lean();
  }
  if (!order) {
    order = await Order.findOne({
      $or: [
        { orderNumber: new RegExp(`^${escaped}$`, "i") },
        { trackingNumber: new RegExp(`^${escaped}$`, "i") },
      ],
    })
      .select("_id user orderNumber orderStatus carrier trackingNumber estimatedDelivery shipment shipmentStatus")
      .lean();
  }
  if (!order) {
    // Also allow lookup by SkyNet AWB number directly
    const shipByAwb = await Shipment.findOne({ awbNumber: new RegExp(`^${escaped}$`, "i"), isActive: true })
      .select("order")
      .lean();
    if (shipByAwb?.order) {
      order = await Order.findById(shipByAwb.order)
        .select("_id user orderNumber orderStatus carrier trackingNumber estimatedDelivery shipment shipmentStatus")
        .lean();
    }
  }
  if (!order) {
    return res.status(404).json({ success: false, message: "Order not found" });
  }

  // Strictly enforce customer privacy — only the order owner or an admin may access
  const isAdmin = ["admin", "superadmin", "ghost_admin"].includes(String(req.user?.role || "").toLowerCase());
  if (!isAdmin && String(order.user) !== String(req.user?._id)) {
    return res.status(403).json({ success: false, message: "Not authorized to view tracking for this order" });
  }

  let shipment = await Shipment.findOne({
    order: order._id,
    $or: [{ shipmentType: "outbound" }, { shipmentType: { $exists: false } }],
    isActive: true,
  })
    .select("_id provider shipmentType awbNumber bookingStatus shipmentStatus estimatedDeliveryAt deliveredAt lastTrackedAt trackingHistory receiver.city receiver.country createdAt updatedAt")
    .lean();

  if (!shipment) {
    return res.json({
      success: true,
      hasShipment: false,
      orderNumber: order.orderNumber,
      shipment: null,
    });
  }

  // Auto-refresh live SkyNet tracking non-fatally if AWB is booked & last poll was > 2 minutes ago (or explicit ?refresh=true)
  const isTerminal = ["Delivered", "Cancelled", "Returned"].includes(shipment.shipmentStatus);
  const forceRefresh = String(req.query?.refresh || "").toLowerCase() === "true";
  const lastTrackedMs = shipment.lastTrackedAt ? new Date(shipment.lastTrackedAt).getTime() : 0;
  const staleThresholdMs = 2 * 60 * 1000;
  if (shipment.awbNumber && shipment.bookingStatus === "booked" && !isTerminal && (forceRefresh || Date.now() - lastTrackedMs > staleThresholdMs)) {
    try {
      const synced = await syncShipmentTracking(shipment._id);
      if (synced?.shipment) {
        shipment = typeof synced.shipment.toObject === "function" ? synced.shipment.toObject() : synced.shipment;
      }
    } catch (_) {
      // Non-fatal: still return last known status & AWB cleanly without leaking provider errors
    }
  }

  // Sanitize booking status & events — NEVER expose internal errors, credentials, or admin notes
  const customerBookingLabel =
    shipment.bookingStatus === "booked"
      ? "Booked"
      : shipment.bookingStatus === "cancelled"
        ? "Cancelled"
        : "Preparing Shipment";

  const isDeliveryException = shipment.shipmentStatus === "Delivery Exception";

  res.json({
    success: true,
    hasShipment: true,
    orderNumber: order.orderNumber,
    shipment: {
      courierProvider: "SkyNet Worldwide Express",
      awbNumber: shipment.awbNumber || "",
      bookingStatus: customerBookingLabel,
      deliveryStatus:
        ["Booking Failed", "Booking Unknown"].includes(shipment.shipmentStatus)
          ? "Pending Dispatch"
          : shipment.shipmentStatus,
      estimatedDeliveryAt: shipment.estimatedDeliveryAt || order.estimatedDelivery || null,
      deliveredAt: shipment.deliveredAt || null,
      lastTrackedAt: shipment.lastTrackedAt || null,
      bookedAt: shipment.bookingStatus === "booked" ? shipment.updatedAt || shipment.createdAt || null : null,
      isDeliveryException,
      destinationCity: shipment.receiver?.city || "",
      destinationCountry: shipment.receiver?.country || "",
      trackingHistory: (shipment.trackingHistory || []).map((ev) => ({
        status: ev.normalizedStatus,
        description: ev.providerDescription || ev.normalizedStatus,
        location: ev.location || [ev.city, ev.country].filter(Boolean).join(", "),
        eventAt: ev.eventAt,
      })),
    },
  });
});

// ─────────────────────────────────────────────────────────────────
// CUSTOMER: PRIVACY-PROTECTED RETURN PICKUP SHIPMENT TRACKING
// GET /api/shipping/returns/:returnId/tracking
// ─────────────────────────────────────────────────────────────────
export const getCustomerReturnShipmentTracking = asyncHandler(async (req, res) => {
  const rawParam = String(req.params.returnId || "").trim().replace(/^#+/, "");
  if (!rawParam) {
    return res.status(400).json({ success: false, message: "Return identifier is required" });
  }

  const returnDoc = await findReturnByIdOrCode(rawParam);
  if (!returnDoc) {
    return res.status(404).json({ success: false, message: "Return request not found" });
  }

  const isAdmin = ["admin", "superadmin", "ghost_admin"].includes(String(req.user?.role || "").toLowerCase());
  if (!isAdmin && String(returnDoc.userId) !== String(req.user?._id)) {
    return res.status(403).json({ success: false, message: "Not authorized to view tracking for this return" });
  }

  let shipment = await Shipment.findOne({
    returnOrder: returnDoc._id,
    shipmentType: "return",
    isActive: true,
  })
    .select(
      "_id provider shipmentType orderNumber awbNumber serviceCode serviceName bookingStatus shipmentStatus estimatedDeliveryAt deliveredAt lastTrackedAt trackingHistory sender.city sender.country receiver.city receiver.country collection createdAt updatedAt"
    )
    .lean();

  if (!shipment) {
    return res.json({
      success: true,
      hasShipment: false,
      returnId: returnDoc._id,
      shipment: null,
    });
  }

  const isTerminal = ["Delivered", "Cancelled", "Returned"].includes(shipment.shipmentStatus);
  const forceRefresh = String(req.query?.refresh || "").toLowerCase() === "true";
  const lastTrackedMs = shipment.lastTrackedAt ? new Date(shipment.lastTrackedAt).getTime() : 0;
  if (
    shipment.awbNumber &&
    shipment.bookingStatus === "booked" &&
    !isTerminal &&
    (forceRefresh || Date.now() - lastTrackedMs > 2 * 60 * 1000)
  ) {
    try {
      const synced = await syncShipmentTracking(shipment._id);
      if (synced?.shipment) {
        shipment = typeof synced.shipment.toObject === "function" ? synced.shipment.toObject() : synced.shipment;
      }
    } catch (_) {}
  }

  res.json({
    success: true,
    hasShipment: true,
    returnId: returnDoc._id,
    orderNumber: shipment.orderNumber || "",
    shipment: {
      shipmentType: "return",
      courierProvider: "SkyNet Worldwide Express",
      serviceCode: shipment.serviceCode || "EDOR",
      serviceName: shipment.serviceName || "Domestic Express Return Services",
      awbNumber: shipment.awbNumber || "",
      bookingStatus:
        shipment.bookingStatus === "booked"
          ? "Booked"
          : shipment.bookingStatus === "cancelled"
            ? "Cancelled"
            : "Preparing Pickup",
      deliveryStatus:
        ["Booking Failed", "Booking Unknown"].includes(shipment.shipmentStatus)
          ? "Pickup Pending"
          : shipment.shipmentStatus,
      pickupCity: shipment.sender?.city || "",
      warehouseCity: shipment.receiver?.city || "Sharjah",
      collectionScheduledDate: shipment.collection?.scheduledDate || "",
      estimatedDeliveryAt: shipment.estimatedDeliveryAt || null,
      deliveredAt: shipment.deliveredAt || null,
      lastTrackedAt: shipment.lastTrackedAt || null,
      trackingHistory: (shipment.trackingHistory || []).map((ev) => ({
        status: ev.normalizedStatus,
        description: ev.providerDescription || ev.normalizedStatus,
        location: ev.location || [ev.city, ev.country].filter(Boolean).join(", "),
        eventAt: ev.eventAt,
      })),
    },
  });
});

