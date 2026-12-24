import crypto from "crypto";
import mongoose from "mongoose";
import axios from "axios";
import nodemailer from "nodemailer";
import Shipment from "../../../../models/Shipment.js";
import ShipmentJob from "../../../../models/ShipmentJob.js";
import Order from "../../../../models/Order.js";
import Return from "../../../../models/Return.js";
import Setting from "../../../../models/Setting.js";
import User from "../../../../models/User.js";
import {
  VERIFIED_CUSTOMER_OPERATIONS,
  getSkyNetRuntimeConfig,
  getServiceTypeName,
} from "../client/endpoint.config.js";
import { invokeFfdxSoapOperation, generateCorrelationId } from "../client/soap.client.js";
import {
  buildShipmentDraftFromOrder,
  buildReturnShipmentDraft,
} from "../builders/customs.builder.js";
import {
  buildUploadCMawbWithLabelXmlStream,
  buildFinaliseShipmentXmlStream,
  buildGetShipmentByReferenceXmlStream,
} from "../builders/shipment.builder.js";
import { parseBookingOrShipmentResponse } from "../parsers/response.parser.js";
import {
  fetchAndStoreOfficialSkyNetLabel,
  storeOfficialSkyNetLabel,
} from "./label.service.js";
import { validateDomesticUaeShipmentData } from "../utils/validation.js";
import {
  SkyNetError,
  SkyNetValidationError,
  SkyNetUncertainBookingError,
  redactSensitiveData,
} from "../utils/error.handler.js";
import { withSafeRetry } from "../utils/retry.js";
import { EVENTS } from "../../../../utils/eventConstants.js";
import { notifyAdminsShippingEvent } from "../../../../services/realtimeService.js";

/**
 * Checks whether an order is eligible for automatic SkyNet UAE domestic booking on placement:
 *  - Not cancelled/refunded/returned/delivered
 *  - Payment captured (paymentStatus === "paid") OR Cash on Delivery order placed by customer
 *    (paymentMethod === "cod" and paymentStatus !== "failed")
 */
export const isOrderEligibleForBooking = (order) => {
  if (!order) return { eligible: false, reason: "Order not found" };
  const status = String(order.orderStatus || "").toLowerCase();
  const payStatus = String(order.paymentStatus || "").toLowerCase();
  const payMethod = String(order.paymentMethod || "").toLowerCase();

  if (["cancelled", "refunded", "returned", "delivered"].includes(status)) {
    return { eligible: false, reason: `Order is in ${status} status` };
  }
  if (payStatus === "failed") {
    return { eligible: false, reason: "Order payment failed" };
  }

  const paidConfirmed = payStatus === "paid";
  const codPlaced = payMethod === "cod";

  if (!paidConfirmed && !codPlaced) {
    return {
      eligible: false,
      reason: "Online payment has not been confirmed yet",
    };
  }
  return { eligible: true, reason: paidConfirmed ? "payment_confirmed" : "cod_order_placed" };
};

export const buildInternalShipmentReference = (order, prefix = "NSH") => {
  const ordTag = String(order.orderNumber || String(order._id).slice(-6))
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}-${ordTag}-${suffix}`;
};

export const findReturnByIdOrCode = async (returnIdentifier) => {
  const clean = String(returnIdentifier || "").trim().replace(/^#+/, "");
  if (!clean) return null;
  if (mongoose.Types.ObjectId.isValid(clean)) {
    const byId = await Return.findById(clean);
    if (byId) return byId;
  }
  const suffix = clean.replace(/^RET-/i, "").toLowerCase();
  if (/^[0-9a-f]{4,8}$/i.test(suffix)) {
    const recent = await Return.find().sort({ createdAt: -1 }).limit(300);
    const match = recent.find((r) => String(r._id).toLowerCase().endsWith(suffix));
    if (match) return match;
  }
  return null;
};

export const findOrderByIdOrNumber = async (orderIdentifier) => {
  const clean = String(orderIdentifier || "").trim().replace(/^#+/, "");
  if (!clean) return null;
  if (mongoose.Types.ObjectId.isValid(clean)) {
    const byId = await Order.findById(clean);
    if (byId) return byId;
  }
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Order.findOne({ orderNumber: new RegExp(`^${escaped}$`, "i") });
};

/**
 * Idempotently creates or returns the active Shipment record for an Order.
 * Accepts either a MongoDB ObjectId or a human-readable Order Number (e.g. ORD-44D183 / #ORD-44D183).
 * Uses the DB unique partial index on { order, provider, isActive: true } to prevent duplicates.
 */
export const ensureShipmentForOrder = async (orderId, { actor = null } = {}) => {
  const order = await findOrderByIdOrNumber(orderId);
  if (!order) {
    throw new SkyNetError(`Order "${String(orderId || "").trim()}" not found`, {
      code: "ORDER_NOT_FOUND",
      statusCode: 404,
    });
  }

  const existing = await Shipment.findOne({
    order: order._id,
    provider: "skynet",
    shipmentType: "outbound",
    isActive: true,
  });
  if (existing) {
    return { shipment: existing, created: false, order };
  }

  const [cfg, customerUser] = await Promise.all([
    getSkyNetRuntimeConfig(),
    order.user ? User.findById(order.user).select("name email phone").lean() : Promise.resolve(null),
  ]);

  const draft = await buildShipmentDraftFromOrder({ order, customerUser, config: cfg });
  const internalReference = buildInternalShipmentReference(order, "NSH");
  const resolvedServiceCode = String(cfg.defaultServiceCode || "EDO").trim().toUpperCase();

  try {
    const shipment = await Shipment.create({
      order: order._id,
      shipmentType: "outbound",
      returnOrder: null,
      orderNumber: order.orderNumber || `ORD-${String(order._id).slice(-6).toUpperCase()}`,
      customer: order.user || null,
      provider: "skynet",
      environment: cfg.environment,
      internalReference,
      serviceCode: resolvedServiceCode,
      serviceName: getServiceTypeName(resolvedServiceCode) || resolvedServiceCode,
      bookingStatus: "pending",
      shipmentStatus: "Pending",
      isActive: true,
      isCod: draft.isCod,
      codAmount: draft.codAmount,
      sender: draft.sender,
      receiver: draft.receiver,
      packages: draft.packages,
      packageCount: draft.packageCount,
      totalWeightKg: draft.totalWeightKg,
      customs: draft.customs,
      auditLog: [
        {
          action: "shipment_created",
          actorId: actor?._id || null,
          actorName: actor?.name || "System",
          actorRole: actor?.role || "system",
          reason: draft.validation.valid
            ? "Initialized for SkyNet UAE domestic delivery"
            : `Flagged missing/invalid UAE domestic delivery fields (${draft.validation.missingFields.length})`,
          metadata: { missingFields: draft.validation.missingFields },
        },
      ],
    });

    if (!order.shipment) {
      order.shipment = shipment._id;
      order.shipmentStatus = shipment.shipmentStatus;
      order.carrier = order.carrier || "SkyNet Worldwide Express";
      await order.save();
    }

    return { shipment, created: true, order };
  } catch (err) {
    // Handle concurrent unique index race gracefully
    if (err?.code === 11000) {
      const raced = await Shipment.findOne({
        order: order._id,
        provider: "skynet",
        shipmentType: "outbound",
        isActive: true,
      });
      if (raced) return { shipment: raced, created: false, order };
    }
    throw err;
  }
};

/**
 * Idempotently creates or returns the active SkyNet UAE RETURN pickup Shipment for a Return order.
 * Swaps sender (customer UAE pickup address) & receiver (NAASHYOL Sharjah warehouse).
 */
export const ensureShipmentForReturn = async (returnId, { actor = null } = {}) => {
  const returnDoc = await findReturnByIdOrCode(returnId);
  if (!returnDoc) {
    throw new SkyNetError(`Return "${String(returnId || "").trim()}" not found`, {
      code: "RETURN_NOT_FOUND",
      statusCode: 404,
    });
  }

  // Strictly enforce admin verification & approval before any return shipment is created or sent to SkyNet
  const normalizedReturnStatus = String(returnDoc.status || "").toLowerCase();
  if (normalizedReturnStatus !== "approved" && !returnDoc.isForce) {
    throw new SkyNetValidationError(
      `Return request is currently "${returnDoc.status || "pending"}". An admin must verify and approve the return request before processing it with SkyNet.`
    );
  }

  const order = await Order.findById(returnDoc.orderId);
  if (!order) {
    throw new SkyNetError("Associated order for this return was not found", {
      code: "ORDER_NOT_FOUND",
      statusCode: 404,
    });
  }

  const existing = await Shipment.findOne({
    returnOrder: returnDoc._id,
    provider: "skynet",
    shipmentType: "return",
    isActive: true,
  });
  if (existing) {
    return { shipment: existing, created: false, returnDoc, order };
  }

  const [cfg, customerUser] = await Promise.all([
    getSkyNetRuntimeConfig(),
    (returnDoc.userId || order.user)
      ? User.findById(returnDoc.userId || order.user).select("name email phone").lean()
      : Promise.resolve(null),
  ]);

  const draft = await buildReturnShipmentDraft({
    returnDoc,
    order,
    customerUser,
    config: cfg,
  });
  const internalReference = buildInternalShipmentReference(order, "NSH-RET");
  const resolvedServiceCode = String(cfg.defaultReturnServiceCode || "EDOR").trim().toUpperCase();

  try {
    const shipment = await Shipment.create({
      order: order._id,
      shipmentType: "return",
      returnOrder: returnDoc._id,
      orderNumber: order.orderNumber || `ORD-${String(order._id).slice(-6).toUpperCase()}`,
      customer: returnDoc.userId || order.user || null,
      provider: "skynet",
      environment: cfg.environment,
      internalReference,
      serviceCode: resolvedServiceCode,
      serviceName: getServiceTypeName(resolvedServiceCode) || resolvedServiceCode,
      bookingStatus: "pending",
      shipmentStatus: "Pending",
      isActive: true,
      isCod: false,
      codAmount: 0,
      sender: draft.sender,
      receiver: draft.receiver,
      packages: draft.packages,
      packageCount: draft.packageCount,
      totalWeightKg: draft.totalWeightKg,
      customs: draft.customs,
      auditLog: [
        {
          action: "return_shipment_created",
          actorId: actor?._id || null,
          actorName: actor?.name || "System",
          actorRole: actor?.role || "system",
          reason: draft.validation.valid
            ? `Initialized UAE domestic return pickup for Return #${String(returnDoc._id).slice(-6).toUpperCase()}`
            : `Flagged missing/invalid UAE return pickup fields (${draft.validation.missingFields.length})`,
          metadata: {
            returnId: String(returnDoc._id),
            missingFields: draft.validation.missingFields,
          },
        },
      ],
    });

    returnDoc.shipment = shipment._id;
    returnDoc.carrier = "SkyNet Worldwide Express";
    returnDoc.shipmentStatus = shipment.shipmentStatus;
    await returnDoc.save();

    return { shipment, created: true, returnDoc, order };
  } catch (err) {
    if (err?.code === 11000) {
      const raced = await Shipment.findOne({
        returnOrder: returnDoc._id,
        provider: "skynet",
        shipmentType: "return",
        isActive: true,
      });
      if (raced) return { shipment: raced, created: false, returnDoc, order };
    }
    throw err;
  }
};

/**
 * Executes the verified SkyNet FFDX booking workflow for a Shipment:
 *   1. Validates all mandatory international & customs data (NEVER fabricates HS codes)
 *   2. Atomically locks bookingStatus -> "processing" to prevent concurrent duplicate submissions
 *   3. Calls UploadCMawbWithLabelToServer (verified FFDX SOAP operation)
 *   4. Calls FinaliseShipment when AWB/reference is returned
 *   5. Stores official returned label via Cloudflare R2
 *   6. On post-transmit network timeout -> sets Booking Unknown (NEVER auto-retries!)
 */
export const executeSkyNetShipmentBooking = async (shipmentId, { actor = null } = {}) => {
  // Atomic state claim prevents two workers/admins from booking the same shipment simultaneously
  const shipment = await Shipment.findOneAndUpdate(
    {
      _id: shipmentId,
      isActive: true,
      bookingStatus: { $in: ["pending", "failed"] },
    },
    {
      $set: {
        bookingStatus: "processing",
        shipmentStatus: "Booking Processing",
      },
    },
    { new: true }
  );

  if (!shipment) {
    const current = await Shipment.findById(shipmentId);
    if (!current) {
      throw new SkyNetError("Shipment not found", { code: "SHIPMENT_NOT_FOUND", statusCode: 404 });
    }
    if (current.bookingStatus === "booked") {
      return { shipment: current, alreadyBooked: true };
    }
    if (current.bookingStatus === "unknown") {
      throw new SkyNetUncertainBookingError(
        "This shipment is in Booking Unknown state. Run Reconciliation (GetShipmentNobyReferences) before any manual retry."
      );
    }
    throw new SkyNetError(
      `Shipment cannot be booked while in "${current.bookingStatus}" status.`,
      { code: "SHIPMENT_STATE_CONFLICT", statusCode: 409 }
    );
  }

  const cfg = await getSkyNetRuntimeConfig();
  const correlationId = generateCorrelationId("BOOK");
  const attemptNumber = (shipment.bookingAttempts?.length || 0) + 1;

  // Race-condition guard: if the customer/admin cancelled the order while this job was queued,
  // abort immediately BEFORE transmitting to SkyNet so no AWB is created for a cancelled order.
  if (shipment.shipmentType !== "return" && shipment.order) {
    const liveOrder = await Order.findById(shipment.order).select("orderStatus cancellationReason").lean();
    if (liveOrder && ["cancelled", "refunded"].includes(String(liveOrder.orderStatus || "").toLowerCase())) {
      shipment.bookingStatus = "cancelled";
      shipment.shipmentStatus = "Cancelled";
      shipment.isActive = false;
      shipment.nextTrackPollAt = null;
      shipment.cancellation = {
        cancelledAt: new Date(),
        cancelledBy: "system",
        reason: liveOrder.cancellationReason || "Order cancelled before SkyNet transmission",
        carrierCancellationStatus: "cancelled_before_booking",
        carrierCancellationResponse: "Aborted prior to SkyNet SOAP call — no AWB generated.",
      };
      shipment.auditLog.push({
        action: "booking_aborted_order_cancelled",
        actorName: "System",
        actorRole: "system",
        reason: "Order was already cancelled before transmitting to SkyNet.",
      });
      await shipment.save();
      return { shipment, abortedOrderCancelled: true };
    }
  }

  // Step 1: Validate UAE domestic address & parcel data (strictly UAE-only, no international deliveries)
  const validation = validateDomesticUaeShipmentData({
    sender: shipment.sender,
    receiver: shipment.receiver,
    packages: shipment.packages,
  });

  shipment.customs.isValid = validation.valid;
  shipment.customs.missingFields = validation.missingFields;

  if (!validation.valid) {
    const msg = `Missing/invalid UAE domestic shipping fields: ${validation.missingFields.join(", ")}`;
    shipment.bookingStatus = "failed";
    shipment.shipmentStatus = "Booking Failed";
    shipment.lastError = {
      code: "SKYNET_UAE_VALIDATION_FAILED",
      message: msg,
      correlationId,
      soapFault: false,
      timestamp: new Date(),
    };
    shipment.bookingAttempts.push({
      attemptNumber,
      operation: "PreFlightValidation",
      correlationId,
      startedAt: new Date(),
      completedAt: new Date(),
      outcome: "blocked_validation",
      errorCode: "SKYNET_UAE_VALIDATION_FAILED",
      errorMessage: msg,
    });
    await shipment.save();

    if (shipment.shipmentType === "return" && shipment.returnOrder) {
      await Return.findByIdAndUpdate(shipment.returnOrder, {
        $set: { shipment: shipment._id, shipmentStatus: "Booking Failed" },
      }).catch(() => {});
    }

    await notifyAdminsShippingEvent({
      eventName: EVENTS.SHIPMENT_BOOKING_FAILED,
      shipment,
      title:
        shipment.shipmentType === "return"
          ? "Return Pickup Flagged: Invalid UAE Address/Parcel Data"
          : "Shipment Flagged: Invalid UAE Address/Parcel Data",
      message: `Order #${shipment.orderNumber} requires address/parcel correction before SkyNet booking: ${validation.missingFields.slice(0, 3).join(", ")}.`,
    });

    throw new SkyNetValidationError(msg, validation.missingFields);
  }

  // Record booking attempt before transmitting
  shipment.bookingAttempts.push({
    attemptNumber,
    operation: VERIFIED_CUSTOMER_OPERATIONS.UPLOAD_CMAWB_WITH_LABEL.operation,
    correlationId,
    startedAt: new Date(),
    outcome: "started",
  });
  await shipment.save();

  const attemptEntry = shipment.bookingAttempts[shipment.bookingAttempts.length - 1];

  try {
    // Step 2: Upload customer shipment & request official label via verified UploadCMawbWithLabelToServer
    const uploadXml = buildUploadCMawbWithLabelXmlStream({ shipment, config: cfg });
    const uploadRes = await invokeFfdxSoapOperation({
      opSpec: VERIFIED_CUSTOMER_OPERATIONS.UPLOAD_CMAWB_WITH_LABEL,
      xmlStream: uploadXml,
      correlationId,
      configOverride: cfg,
    });

    const parsedUpload = parseBookingOrShipmentResponse({
      rawResult: uploadRes.rawResult,
      parsedInnerXml: uploadRes.parsedInnerXml,
      correlationId,
    });

    if (!parsedUpload.awbNumber) {
      throw new SkyNetError(
        "SkyNet UploadCMawbWithLabelToServer did not return an AWB/ShipmentNumber. Refusing to fabricate AWB.",
        { code: "SKYNET_MISSING_AWB", statusCode: 502, correlationId }
      );
    }

    shipment.awbNumber = parsedUpload.awbNumber;
    const nonZeroRef =
      parsedUpload.providerReference && parsedUpload.providerReference !== "0"
        ? parsedUpload.providerReference
        : "";
    shipment.skynetReference = nonZeroRef || parsedUpload.cmsId || parsedUpload.awbNumber;

    // Step 3: Optional explicit FinaliseShipment (UploadCMawbWithLabelToServer already creates connote & label key in v12)
    if (String(process.env.SKYNET_CALL_FINALISE_SHIPMENT || "false").toLowerCase() === "true") {
      const finaliseXml = buildFinaliseShipmentXmlStream({ shipment, config: cfg });
      await invokeFfdxSoapOperation({
        opSpec: VERIFIED_CUSTOMER_OPERATIONS.FINALISE_SHIPMENT,
        xmlStream: finaliseXml,
        correlationId,
        configOverride: cfg,
      });
    }

    // Step 4: Fetch and store official SkyNet PrintDoc label in Cloudflare R2
    let labelStored = false;
    try {
      shipment.label = await fetchAndStoreOfficialSkyNetLabel({
        shipment,
        labelFile: "docConnoteStyle2.aspx?qr=1",
        format: "pic",
        configOverride: cfg,
      });
      labelStored = true;
    } catch (labelErr) {
      console.error("Non-fatal SkyNet official label fetch/store error:", labelErr.message);
    }

    shipment.bookingStatus = "booked";
    shipment.shipmentStatus = "Booked";
    shipment.lastError = { code: "", message: "", correlationId: "", soapFault: false, timestamp: null };
    shipment.nextTrackPollAt = new Date(Date.now() + cfg.trackingPollIntervalMinutes * 60 * 1000);
    attemptEntry.completedAt = new Date();
    attemptEntry.outcome = "succeeded";
    attemptEntry.providerReference = shipment.skynetReference;
    attemptEntry.awbNumber = shipment.awbNumber;
    shipment.auditLog.push({
      action: "shipment_booked",
      actorId: actor?._id || null,
      actorName: actor?.name || "System",
      actorRole: actor?.role || "system",
      reason: `Booked via SkyNet FFDX (AWB: ${shipment.awbNumber})`,
      metadata: { correlationId, awbNumber: shipment.awbNumber, labelStored },
    });
    await shipment.save();

    const isReturnShipment = shipment.shipmentType === "return" && Boolean(shipment.returnOrder);

    if (isReturnShipment) {
      await Return.findByIdAndUpdate(shipment.returnOrder, {
        $set: {
          carrier: "SkyNet Worldwide Express",
          tracking: shipment.awbNumber,
          shipment: shipment._id,
          shipmentStatus: "Booked",
          deliveryStatus: "Pickup Pending",
        },
      });

      await notifyAdminsShippingEvent({
        eventName: EVENTS.SHIPMENT_BOOKED,
        shipment,
        title: "SkyNet Return Pickup Booked",
        message: `Return pickup for order #${shipment.orderNumber} booked with SkyNet. AWB: ${shipment.awbNumber}.`,
        notifyCustomer: true,
        customerTitle: "Return Pickup Scheduled",
        customerMessage: `Your UAE return pickup for order #${shipment.orderNumber} has been booked with SkyNet Worldwide Express (AWB: ${shipment.awbNumber}).`,
      });
    } else {
      // Update corresponding outbound Order
      await Order.findByIdAndUpdate(shipment.order, {
        $set: {
          carrier: "SkyNet Worldwide Express",
          trackingNumber: shipment.awbNumber,
          shipment: shipment._id,
          shipmentStatus: "Booked",
        },
      });

      await notifyAdminsShippingEvent({
        eventName: EVENTS.SHIPMENT_BOOKED,
        shipment,
        title: "SkyNet Shipment Booked",
        message: `Order #${shipment.orderNumber} booked with SkyNet. AWB: ${shipment.awbNumber}.`,
        notifyCustomer: true,
        customerTitle: "Shipment Booked",
        customerMessage: `Your order #${shipment.orderNumber} has been booked with SkyNet Worldwide Express (AWB: ${shipment.awbNumber}).`,
      });
    }

    if (labelStored) {
      await notifyAdminsShippingEvent({
        eventName: EVENTS.SHIPMENT_LABEL_READY,
        shipment,
        title: "SkyNet Label Available",
        message: `Official courier label is ready to download for order #${shipment.orderNumber} (AWB: ${shipment.awbNumber}).`,
      });
    }

    return { shipment, alreadyBooked: false };
  } catch (err) {
    const safeMsg = redactSensitiveData(err?.message || "SkyNet booking failed");
    const isUncertain = err instanceof SkyNetUncertainBookingError || Boolean(err?.uncertainOutcome);
    const isConfigBlocked =
      err?.code === "SKYNET_CONFIG_INVALID" || err?.code === "SKYNET_SCHEMA_UNVERIFIED";

    shipment.bookingStatus = isUncertain ? "unknown" : "failed";
    shipment.shipmentStatus = isUncertain ? "Booking Unknown" : "Booking Failed";
    shipment.lastError = {
      code: err?.code || "SKYNET_BOOKING_FAILED",
      message: safeMsg,
      correlationId,
      soapFault: Boolean(err?.soapFault),
      timestamp: new Date(),
    };
    attemptEntry.completedAt = new Date();
    attemptEntry.outcome = isUncertain ? "unknown" : isConfigBlocked ? "blocked_config" : "failed";
    attemptEntry.errorCode = err?.code || "SKYNET_BOOKING_FAILED";
    attemptEntry.errorMessage = safeMsg;
    await shipment.save();

    if (shipment.shipmentType === "return" && shipment.returnOrder) {
      await Return.findByIdAndUpdate(shipment.returnOrder, {
        $set: { shipment: shipment._id, shipmentStatus: shipment.shipmentStatus },
      }).catch(() => {});
    } else {
      await Order.findByIdAndUpdate(shipment.order, {
        $set: { shipment: shipment._id, shipmentStatus: shipment.shipmentStatus },
      }).catch(() => {});
    }

    await notifyAdminsShippingEvent({
      eventName: isUncertain ? EVENTS.SHIPMENT_BOOKING_UNKNOWN : EVENTS.SHIPMENT_BOOKING_FAILED,
      shipment,
      title: isUncertain ? "SkyNet Booking Outcome Unknown" : "SkyNet Booking Failed",
      message: isUncertain
        ? `Order #${shipment.orderNumber} timed out during SkyNet booking. Run Reconciliation before retrying.`
        : `Order #${shipment.orderNumber} booking failed: ${safeMsg.slice(0, 180)}`,
    });

    throw err;
  }
};

/**
 * Reconciles an uncertain ("Booking Unknown") or pending shipment by calling
 * verified FFDX GetShipmentNobyReferences with shipment.internalReference.
 */
export const reconcileShipmentWithSkyNet = async (shipmentId, { actor = null } = {}) => {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) {
    throw new SkyNetError("Shipment not found", { code: "SHIPMENT_NOT_FOUND", statusCode: 404 });
  }

  const cfg = await getSkyNetRuntimeConfig();
  const correlationId = generateCorrelationId("REC");
  const xmlStream = buildGetShipmentByReferenceXmlStream({
    internalReference: shipment.internalReference,
    config: cfg,
  });

  const soapRes = await withSafeRetry(
    () =>
      invokeFfdxSoapOperation({
        opSpec: VERIFIED_CUSTOMER_OPERATIONS.GET_SHIPMENT_NO_BY_REFERENCES,
        xmlStream,
        correlationId,
        configOverride: cfg,
      }),
    { maxAttempts: 2, baseDelayMs: 500 }
  );

  const parsed = parseBookingOrShipmentResponse({
    rawResult: soapRes.rawResult,
    parsedInnerXml: soapRes.parsedInnerXml,
    correlationId,
  });

  if (parsed.awbNumber) {
    shipment.awbNumber = parsed.awbNumber;
    shipment.skynetReference = parsed.providerReference || parsed.awbNumber;
    shipment.bookingStatus = "booked";
    shipment.shipmentStatus = "Booked";
    shipment.lastError = { code: "", message: "", correlationId: "", soapFault: false, timestamp: null };
    shipment.nextTrackPollAt = new Date(Date.now() + cfg.trackingPollIntervalMinutes * 60 * 1000);
    shipment.bookingAttempts.push({
      attemptNumber: (shipment.bookingAttempts?.length || 0) + 1,
      operation: VERIFIED_CUSTOMER_OPERATIONS.GET_SHIPMENT_NO_BY_REFERENCES.operation,
      correlationId,
      startedAt: new Date(),
      completedAt: new Date(),
      outcome: "reconciled",
      providerReference: shipment.skynetReference,
      awbNumber: shipment.awbNumber,
    });
    shipment.auditLog.push({
      action: "booking_reconciled_found",
      actorId: actor?._id || null,
      actorName: actor?.name || "Admin",
      actorRole: actor?.role || "admin",
      reason: `Recovered existing SkyNet AWB ${shipment.awbNumber} via GetShipmentNobyReferences`,
      metadata: { correlationId, awbNumber: shipment.awbNumber },
    });
    await shipment.save();

    if (shipment.shipmentType === "return" && shipment.returnOrder) {
      await Return.findByIdAndUpdate(shipment.returnOrder, {
        $set: {
          carrier: "SkyNet Worldwide Express",
          tracking: shipment.awbNumber,
          shipment: shipment._id,
          shipmentStatus: "Booked",
          deliveryStatus: "Pickup Pending",
        },
      });
    } else {
      await Order.findByIdAndUpdate(shipment.order, {
        $set: {
          carrier: "SkyNet Worldwide Express",
          trackingNumber: shipment.awbNumber,
          shipment: shipment._id,
          shipmentStatus: "Booked",
        },
      });
    }

    await notifyAdminsShippingEvent({
      eventName: EVENTS.SHIPMENT_BOOKED,
      shipment,
      title: "SkyNet Booking Reconciled",
      message: `Reconciled order #${shipment.orderNumber} with existing SkyNet AWB: ${shipment.awbNumber}.`,
    });

    return { reconciled: true, foundAtProvider: true, shipment };
  }

  // Confirmed not present at SkyNet: safe to transition from "unknown" -> "failed" so admin can manually retry
  if (shipment.bookingStatus === "unknown") {
    shipment.bookingStatus = "failed";
    shipment.shipmentStatus = "Booking Failed";
    shipment.lastError = {
      code: "RECONCILED_NOT_FOUND_AT_PROVIDER",
      message: "Verified via GetShipmentNobyReferences that no shipment exists at SkyNet for this reference. Safe to retry.",
      correlationId,
      soapFault: false,
      timestamp: new Date(),
    };
  }
  shipment.auditLog.push({
    action: "booking_reconciled_not_found",
    actorId: actor?._id || null,
    actorName: actor?.name || "Admin",
    actorRole: actor?.role || "admin",
    reason: "Provider lookup returned no existing shipment for internal reference; cleared for manual retry",
    metadata: { correlationId },
  });
  await shipment.save();

  return { reconciled: true, foundAtProvider: false, shipment };
};

/**
 * Helper: sends an optional carrier-side void/cancel notification email to SkyNet UAE operations
 * when SKYNET_CANCEL_NOTIFY_EMAIL is configured in .env (since FFDX v12 SOAP has no VoidAWB endpoint).
 */
const tryNotifySkyNetCancelByEmail = async ({ shipment, reason, cfg }) => {
  const notifyTo = String(process.env.SKYNET_CANCEL_NOTIFY_EMAIL || "").trim();
  if (!notifyTo) return { sent: false, detail: "" };

  try {
    const smtpSettings = await Setting.find({
      key: { $in: ["smtpHost", "smtpPort", "smtpUser", "smtpPass"] },
    }).lean();
    const sMap = Object.fromEntries(smtpSettings.map((d) => [d.key, d.value]));
    const host = String(process.env.SMTP_HOST || sMap.smtpHost || "").trim();
    const port = Number(process.env.SMTP_PORT || sMap.smtpPort || 587);
    const user = String(process.env.SMTP_USER || sMap.smtpUser || "").trim();
    const pass = String(process.env.SMTP_PASS || sMap.smtpPass || "").trim();
    if (!host || !user || !pass) {
      return { sent: false, detail: "SMTP credentials not configured for SkyNet email notification" };
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: cfg?.sender?.email || user,
      to: notifyTo,
      subject: `[NAASHYOL] Urgent AWB Cancellation Request — AWB ${shipment.awbNumber} (${shipment.orderNumber})`,
      text: [
        `Dear SkyNet UAE Operations Team,`,
        ``,
        `Please VOID / CANCEL the following shipment as the customer has cancelled their order:`,
        ``,
        `AWB / Connote Number : ${shipment.awbNumber}`,
        `Account Number       : ${cfg?.accountNumber || "N/A"}`,
        `Order Number         : ${shipment.orderNumber || "N/A"}`,
        `Customer Reference   : ${shipment.internalReference || "N/A"}`,
        `Service Code         : ${shipment.serviceCode || "EDO"}`,
        `Cancellation Reason  : ${reason || "Customer cancelled order"}`,
        `Cancelled At (UTC)   : ${new Date().toISOString()}`,
        ``,
        `Please confirm voiding so courier pickup is not dispatched.`,
        `— NAASHYOL Fulfillment System`,
      ].join("\n"),
    });

    return { sent: true, detail: `Cancellation request emailed to ${notifyTo}` };
  } catch (err) {
    return { sent: false, detail: redactSensitiveData(err?.message || "Email notification failed") };
  }
};

/**
 * Cancels a SkyNet Shipment cleanly:
 *  1. Immediately cancels any queued ShipmentJob so the worker will never book it.
 *  2. If no AWB was generated yet -> cleanly cancelled before carrier transmission.
 *  3. If an AWB was already booked:
 *     - Calls SKYNET_CANCEL_API_URL if a carrier REST/cancel webhook endpoint is configured.
 *     - Else emails SKYNET_CANCEL_NOTIFY_EMAIL if configured.
 *     - Otherwise marks `manual_void_required` (SkyNet FFDX v12 SOAP exposes no VoidAWB/CancelShipment op)
 *       and sends an urgent Admin real-time alert with the exact AWB to void in GETOnline.
 */
export const cancelSkyNetShipment = async (
  shipmentId,
  { reason = "Cancelled", actor = null, triggeredBy = "admin" } = {}
) => {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) {
    throw new SkyNetError("Shipment not found", { code: "SHIPMENT_NOT_FOUND", statusCode: 404 });
  }
  if (shipment.shipmentStatus === "Delivered") {
    throw new SkyNetValidationError("Delivered shipments cannot be cancelled.");
  }
  if (shipment.shipmentStatus === "Cancelled" && !shipment.isActive) {
    return { shipment, alreadyCancelled: true };
  }

  // 1. Cancel any pending queue jobs for this shipment immediately
  await ShipmentJob.updateMany(
    { shipment: shipment._id, status: "pending" },
    {
      $set: {
        status: "cancelled",
        lastError: {
          code: "ORDER_CANCELLED",
          message: `Job cancelled: ${reason}`,
          timestamp: new Date(),
        },
      },
    }
  ).catch(() => {});

  const cfg = await getSkyNetRuntimeConfig();
  const hadAwb = Boolean(shipment.awbNumber);
  let carrierCancellationStatus = "cancelled_before_booking";
  let carrierCancellationResponse = "Cancelled prior to SkyNet AWB generation — no courier booking created.";

  if (hadAwb) {
    const cancelApiUrl = String(process.env.SKYNET_CANCEL_API_URL || "").trim();
    if (cancelApiUrl) {
      try {
        const headers = { "Content-Type": "application/json" };
        if (cfg.apiKey) headers["Authorization"] = `Bearer ${cfg.apiKey}`;
        const resp = await axios.post(
          cancelApiUrl,
          {
            awbNumber: shipment.awbNumber,
            connoteNo: shipment.awbNumber,
            internalReference: shipment.internalReference,
            orderNumber: shipment.orderNumber,
            accountNumber: cfg.accountNumber,
            reason,
          },
          { headers, timeout: 15000 }
        );
        carrierCancellationStatus = "cancelled_at_carrier";
        carrierCancellationResponse = `Carrier cancel API succeeded (HTTP ${resp.status})`;
      } catch (apiErr) {
        carrierCancellationStatus = "manual_void_required";
        carrierCancellationResponse = `Carrier cancel API failed (${redactSensitiveData(apiErr?.message || "error")}) — void AWB ${shipment.awbNumber} in GETOnline.`;
      }
    } else {
      const emailRes = await tryNotifySkyNetCancelByEmail({ shipment, reason, cfg });
      if (emailRes.sent) {
        carrierCancellationStatus = "carrier_notified_email";
        carrierCancellationResponse = emailRes.detail;
      } else {
        carrierCancellationStatus = "manual_void_required";
        carrierCancellationResponse =
          "SkyNet FFDX v12 SOAP does not expose a remote Cancel/Void AWB operation once finalized. Void AWB in SkyNet GETOnline portal or set SKYNET_CANCEL_NOTIFY_EMAIL / SKYNET_CANCEL_API_URL.";
      }
    }
  }

  shipment.bookingStatus = "cancelled";
  shipment.shipmentStatus = "Cancelled";
  shipment.isActive = false;
  shipment.nextTrackPollAt = null;
  if (shipment.collection && ["requested", "confirmed"].includes(shipment.collection.status)) {
    shipment.collection.status = "cancelled";
  }
  shipment.cancellation = {
    cancelledAt: new Date(),
    cancelledBy: actor?.name || triggeredBy || "user",
    reason,
    carrierCancellationStatus,
    carrierCancellationResponse,
  };
  shipment.auditLog.push({
    action: "shipment_cancelled",
    actorId: actor?._id || null,
    actorName: actor?.name || (triggeredBy === "user" ? "Customer" : "Admin"),
    actorRole: actor?.role || triggeredBy || "system",
    reason,
    metadata: {
      hadAwb,
      awbNumber: shipment.awbNumber || "",
      carrierCancellationStatus,
    },
  });
  await shipment.save();

  if (shipment.shipmentType === "return" && shipment.returnOrder) {
    await Return.findByIdAndUpdate(shipment.returnOrder, {
      $set: { shipmentStatus: "Cancelled" },
    }).catch(() => {});
  } else if (shipment.order) {
    await Order.findByIdAndUpdate(shipment.order, {
      $set: { shipmentStatus: "Cancelled" },
    }).catch(() => {});
  }

  // Real-time alert to Admin Shipping & Notifications
  const alertTitle =
    carrierCancellationStatus === "manual_void_required"
      ? `Void SkyNet AWB ${shipment.awbNumber} (Order Cancelled)`
      : "SkyNet Shipment Cancelled";
  const alertMessage =
    carrierCancellationStatus === "manual_void_required"
      ? `Order #${shipment.orderNumber} was cancelled (${reason}). AWB ${shipment.awbNumber} was already finalized — please void it in SkyNet GETOnline.`
      : carrierCancellationStatus === "cancelled_at_carrier"
        ? `Order #${shipment.orderNumber} and SkyNet AWB ${shipment.awbNumber} were cancelled automatically.`
        : carrierCancellationStatus === "carrier_notified_email"
          ? `Order #${shipment.orderNumber} cancelled. SkyNet operations was automatically emailed to void AWB ${shipment.awbNumber}.`
          : `Order #${shipment.orderNumber} cancelled before SkyNet AWB booking was transmitted.`;

  await notifyAdminsShippingEvent({
    eventName: EVENTS.SHIPMENT_UPDATED,
    shipment,
    title: alertTitle,
    message: alertMessage,
  }).catch(() => {});

  return { shipment, alreadyCancelled: false, carrierCancellationStatus, carrierCancellationResponse };
};

/**
 * Automatically cancels all active outbound SkyNet shipments & queued booking jobs for a cancelled Order.
 * Safe and non-throwing so customer order cancellation always succeeds cleanly.
 */
export const cancelShipmentsForOrder = async (
  orderId,
  { reason = "Customer cancelled order", actor = null, triggeredBy = "user" } = {}
) => {
  try {
    // Also cancel any pending jobs linked directly to this orderId
    await ShipmentJob.updateMany(
      { order: orderId, status: "pending" },
      {
        $set: {
          status: "cancelled",
          lastError: {
            code: "ORDER_CANCELLED",
            message: `Order cancelled: ${reason}`,
            timestamp: new Date(),
          },
        },
      }
    ).catch(() => {});

    const activeShipments = await Shipment.find({
      order: orderId,
      isActive: true,
      $or: [{ shipmentType: "outbound" }, { shipmentType: { $exists: false } }],
      shipmentStatus: { $nin: ["Delivered", "Cancelled"] },
    });

    if (!activeShipments.length) {
      return { cancelledCount: 0, results: [] };
    }

    const results = [];
    for (const s of activeShipments) {
      try {
        const res = await cancelSkyNetShipment(s._id, { reason, actor, triggeredBy });
        results.push({
          shipmentId: s._id,
          awbNumber: s.awbNumber || "",
          carrierCancellationStatus: res.carrierCancellationStatus || s.cancellation?.carrierCancellationStatus,
          carrierCancellationResponse: res.carrierCancellationResponse || s.cancellation?.carrierCancellationResponse,
        });
      } catch (err) {
        console.error("Non-fatal cancelSkyNetShipment error:", redactSensitiveData(err?.message || err));
      }
    }

    return { cancelledCount: results.length, results };
  } catch (err) {
    console.error("Non-fatal cancelShipmentsForOrder error:", redactSensitiveData(err?.message || err));
    return { cancelledCount: 0, results: [], error: redactSensitiveData(err?.message || "Cancel error") };
  }
};

