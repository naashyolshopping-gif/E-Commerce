import crypto from "crypto";
import mongoose from "mongoose";
import Shipment from "../../../../models/Shipment.js";
import Order from "../../../../models/Order.js";
import User from "../../../../models/User.js";
import {
  VERIFIED_CUSTOMER_OPERATIONS,
  getSkyNetRuntimeConfig,
  getServiceTypeName,
} from "../client/endpoint.config.js";
import { invokeFfdxSoapOperation, generateCorrelationId } from "../client/soap.client.js";
import { buildShipmentDraftFromOrder } from "../builders/customs.builder.js";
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
import { validateInternationalShipmentData } from "../utils/validation.js";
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
 * Checks whether an order is eligible for automatic SkyNet international booking:
 *  - Not cancelled/refunded/returned
 *  - Payment captured (paymentStatus === "paid") OR COD explicitly accepted/confirmed
 *    (paymentMethod === "cod" && orderStatus in ["confirmed", "processing"])
 */
export const isOrderEligibleForBooking = (order) => {
  if (!order) return { eligible: false, reason: "Order not found" };
  const status = String(order.orderStatus || "").toLowerCase();
  const payStatus = String(order.paymentStatus || "").toLowerCase();
  const payMethod = String(order.paymentMethod || "").toLowerCase();

  if (["cancelled", "refunded", "returned", "delivered"].includes(status)) {
    return { eligible: false, reason: `Order is in ${status} status` };
  }
  const paidConfirmed = payStatus === "paid";
  const codAccepted = payMethod === "cod" && ["confirmed", "processing"].includes(status);

  if (!paidConfirmed && !codAccepted) {
    return {
      eligible: false,
      reason:
        payMethod === "cod"
          ? "COD order must be explicitly confirmed/accepted before shipping"
          : "Payment has not been confirmed yet",
    };
  }
  return { eligible: true, reason: paidConfirmed ? "payment_confirmed" : "cod_accepted" };
};

export const buildInternalShipmentReference = (order) => {
  const ordTag = String(order.orderNumber || String(order._id).slice(-6))
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `NSH-${ordTag}-${suffix}`;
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
  const internalReference = buildInternalShipmentReference(order);
  const resolvedServiceCode =
    draft.validation?.isInternational === false
      ? "EDO"
      : String(cfg.defaultServiceCode || "EN").trim().toUpperCase();

  try {
    const shipment = await Shipment.create({
      order: order._id,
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
            ? "Initialized for SkyNet international booking"
            : `Flagged missing mandatory international/customs fields (${draft.validation.missingFields.length})`,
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
      const raced = await Shipment.findOne({ order: order._id, provider: "skynet", isActive: true });
      if (raced) return { shipment: raced, created: false, order };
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

  // Step 1: Validate international address, packages, weight, dimensions & customs strictly
  const validation = validateInternationalShipmentData({
    sender: shipment.sender,
    receiver: shipment.receiver,
    packages: shipment.packages,
    customs: shipment.customs,
    supportedCountries: cfg.supportedDestinationCountries,
  });

  shipment.customs.isValid = validation.valid;
  shipment.customs.missingFields = validation.missingFields;

  if (!validation.valid) {
    const msg = `Missing mandatory international shipping/customs fields: ${validation.missingFields.join(", ")}`;
    shipment.bookingStatus = "failed";
    shipment.shipmentStatus = "Booking Failed";
    shipment.lastError = {
      code: "SKYNET_CUSTOMS_VALIDATION_FAILED",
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
      errorCode: "SKYNET_CUSTOMS_VALIDATION_FAILED",
      errorMessage: msg,
    });
    await shipment.save();

    await notifyAdminsShippingEvent({
      eventName: EVENTS.SHIPMENT_BOOKING_FAILED,
      shipment,
      title: "Shipment Flagged: Missing Customs/Package Data",
      message: `Order #${shipment.orderNumber} requires customs/package correction before SkyNet booking: ${validation.missingFields.slice(0, 3).join(", ")}.`,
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

    // Update corresponding Order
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

    await Order.findByIdAndUpdate(shipment.order, {
      $set: { shipment: shipment._id, shipmentStatus: shipment.shipmentStatus },
    }).catch(() => {});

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

