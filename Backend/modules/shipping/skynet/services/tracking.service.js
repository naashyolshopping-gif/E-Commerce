import Shipment, { TERMINAL_SHIPMENT_STATUSES } from "../../../../models/Shipment.js";
import Order from "../../../../models/Order.js";
import Return from "../../../../models/Return.js";
import {
  VERIFIED_FFDX_OPERATIONS,
  getSkyNetRuntimeConfig,
} from "../client/endpoint.config.js";
import { invokeFfdxSoapOperation, generateCorrelationId } from "../client/soap.client.js";
import {
  buildTrackingDownloadXmlStream,
  mapProviderTrackingEventToStatus,
  buildTrackingEventKey,
} from "../builders/tracking.builder.js";
import { parseTrackingResponse } from "../parsers/response.parser.js";
import { withSafeRetry } from "../utils/retry.js";
import { SkyNetError } from "../utils/error.handler.js";
import { EVENTS } from "../../../../utils/eventConstants.js";
import {
  notifyAdminsShippingEvent,
  notifyOrderStatusChanged,
  notifyRefundUpdated,
} from "../../../../services/realtimeService.js";

/**
 * Maps verified normalized SkyNet shipment statuses to NAASHYOL Order.orderStatus (outbound).
 * NEVER marks an order "delivered" unless a verified Delivered event came from SkyNet.
 */
const SHIPMENT_TO_ORDER_STATUS = {
  "Picked Up": "picked_up",
  "In Transit": "in_transit",
  "Customs Clearance": "in_transit",
  "Out for Delivery": "out_for_delivery",
  Delivered: "delivered",
  Returned: "returned",
};

/**
 * Maps verified normalized SkyNet return shipment statuses to NAASHYOL Return.deliveryStatus.
 */
const SHIPMENT_TO_RETURN_DELIVERY_STATUS = {
  Pending: "Pickup Pending",
  "Booking Processing": "Pickup Pending",
  Booked: "Pickup Pending",
  "Collection Scheduled": "Pickup Pending",
  "Picked Up": "In Transit",
  "In Transit": "In Transit",
  "Out for Delivery": "In Transit",
  Delivered: "Delivered to Warehouse",
  Returned: "Delivered to Warehouse",
};

/**
 * Applies a batch of parsed provider tracking events onto a Shipment document with
 * strict event deduplication, status synchronization, and terminal-state poll cutoff.
 */
export const applyTrackingEventsToShipment = async (shipment, parsedEvents = [], estimatedDeliveryAt = null) => {
  const existingKeys = new Set((shipment.trackingHistory || []).map((ev) => ev.eventKey));
  const previousStatus = shipment.shipmentStatus;
  let addedCount = 0;

  const sortedEvents = [...parsedEvents].sort(
    (a, b) => new Date(a.eventAt).getTime() - new Date(b.eventAt).getTime()
  );

  for (const rawEv of sortedEvents) {
    const eventAt = rawEv.eventAt instanceof Date ? rawEv.eventAt : new Date(rawEv.eventAt);
    if (Number.isNaN(eventAt.getTime())) continue;

    const eventKey = buildTrackingEventKey({
      providerCode: rawEv.providerCode,
      providerDescription: rawEv.providerDescription,
      location: rawEv.location,
      eventAt,
    });
    if (existingKeys.has(eventKey)) continue;

    const normalizedStatus = mapProviderTrackingEventToStatus(
      rawEv.providerCode,
      rawEv.providerDescription
    );

    shipment.trackingHistory.push({
      eventKey,
      providerCode: rawEv.providerCode || "",
      providerDescription: rawEv.providerDescription || "",
      normalizedStatus,
      location: rawEv.location || "",
      city: rawEv.city || "",
      country: rawEv.country || "",
      eventAt,
      recordedAt: new Date(),
    });
    existingKeys.add(eventKey);
    addedCount += 1;
  }

  // Re-sort tracking history chronologically
  shipment.trackingHistory.sort((a, b) => new Date(a.eventAt) - new Date(b.eventAt));

  const latestEvent = shipment.trackingHistory[shipment.trackingHistory.length - 1] || null;
  if (latestEvent) {
    shipment.shipmentStatus = latestEvent.normalizedStatus;
    if (latestEvent.normalizedStatus === "Delivered" && !shipment.deliveredAt) {
      shipment.deliveredAt = latestEvent.eventAt;
    }
  }

  if (estimatedDeliveryAt) {
    shipment.estimatedDeliveryAt = estimatedDeliveryAt;
  }

  const cfg = await getSkyNetRuntimeConfig();
  shipment.lastTrackedAt = new Date();
  shipment.nextTrackPollAt = TERMINAL_SHIPMENT_STATUSES.has(shipment.shipmentStatus)
    ? null
    : new Date(Date.now() + cfg.trackingPollIntervalMinutes * 60 * 1000);

  await shipment.save();

  // Synchronize NAASHYOL Return OR Order delivery status based on shipmentType
  const isReturnShipment = shipment.shipmentType === "return" && Boolean(shipment.returnOrder);

  if (isReturnShipment) {
    const mappedReturnDelivery = SHIPMENT_TO_RETURN_DELIVERY_STATUS[shipment.shipmentStatus];
    const retDoc = await Return.findById(shipment.returnOrder);
    if (retDoc) {
      let retChanged = false;
      if (retDoc.shipmentStatus !== shipment.shipmentStatus) {
        retDoc.shipmentStatus = shipment.shipmentStatus;
        retChanged = true;
      }
      if (mappedReturnDelivery && retDoc.deliveryStatus !== mappedReturnDelivery) {
        retDoc.deliveryStatus = mappedReturnDelivery;
        retChanged = true;
      }
      if (shipment.awbNumber && retDoc.tracking !== shipment.awbNumber) {
        retDoc.tracking = shipment.awbNumber;
        retDoc.carrier = "SkyNet Worldwide Express";
        retChanged = true;
      }
      if (retChanged) {
        await retDoc.save();
        notifyRefundUpdated(retDoc);
      }
    }
  } else {
    const mappedOrderStatus = SHIPMENT_TO_ORDER_STATUS[shipment.shipmentStatus];
    if (mappedOrderStatus && shipment.order) {
      const order = await Order.findById(shipment.order);
      if (order && !["cancelled", "refunded"].includes(order.orderStatus)) {
        let orderChanged = false;
        if (order.shipmentStatus !== shipment.shipmentStatus) {
          order.shipmentStatus = shipment.shipmentStatus;
          orderChanged = true;
        }
        if (order.orderStatus !== mappedOrderStatus) {
          order.orderStatus = mappedOrderStatus;
          orderChanged = true;
        }
        if (shipment.estimatedDeliveryAt) {
          order.estimatedDelivery = shipment.estimatedDeliveryAt;
          orderChanged = true;
        }
        if (shipment.awbNumber && order.trackingNumber !== shipment.awbNumber) {
          order.trackingNumber = shipment.awbNumber;
          order.carrier = "SkyNet Worldwide Express";
          orderChanged = true;
        }
        if (orderChanged) {
          await order.save();
          notifyOrderStatusChanged(order);
        }
      }
    }
  }

  // Trigger admin & customer notifications on key transitions
  if (shipment.shipmentStatus !== previousStatus) {
    const subjectLabel = isReturnShipment ? `return for order #${shipment.orderNumber}` : `order #${shipment.orderNumber}`;
    if (shipment.shipmentStatus === "Delivery Exception") {
      await notifyAdminsShippingEvent({
        eventName: EVENTS.SHIPMENT_EXCEPTION,
        shipment,
        title: isReturnShipment ? "SkyNet Return Pickup Exception" : "SkyNet Delivery Exception",
        message: `Exception on ${subjectLabel} (AWB: ${shipment.awbNumber}): ${latestEvent?.providerDescription || "Action required"}.`,
        notifyCustomer: true,
        customerTitle: isReturnShipment ? "Return Pickup Update" : "Delivery Update",
        customerMessage: `There is a courier exception for your ${subjectLabel}. Check tracking details for the latest update.`,
      });
    } else if (shipment.shipmentStatus === "Delivered") {
      await notifyAdminsShippingEvent({
        eventName: EVENTS.SHIPMENT_DELIVERED,
        shipment,
        title: isReturnShipment ? "SkyNet Return Delivered to Warehouse" : "SkyNet Shipment Delivered",
        message: isReturnShipment
          ? `Return for order #${shipment.orderNumber} (AWB: ${shipment.awbNumber}) was delivered to the NAASHYOL UAE warehouse.`
          : `Order #${shipment.orderNumber} (AWB: ${shipment.awbNumber}) was delivered via SkyNet.`,
        notifyCustomer: true,
        customerTitle: isReturnShipment ? "Return Received at Warehouse" : "Order Delivered",
        customerMessage: isReturnShipment
          ? `Your returned item(s) for order #${shipment.orderNumber} have been received at our Sharjah warehouse.`
          : `Your order #${shipment.orderNumber} has been delivered via SkyNet Worldwide Express.`,
      });
    } else if (addedCount > 0) {
      await notifyAdminsShippingEvent({
        eventName: EVENTS.SHIPMENT_UPDATED,
        shipment,
        title: `${isReturnShipment ? "Return " : ""}Shipment ${shipment.shipmentStatus}`,
        message: `${isReturnShipment ? "Return for " : ""}Order #${shipment.orderNumber} (AWB: ${shipment.awbNumber}) updated to ${shipment.shipmentStatus}.`,
        notifyCustomer: true,
      });
    }
  }

  return { shipment, addedCount };
};

/**
 * Fetches live tracking updates from SkyNet FFDX (TrackingDownload via WSDataTransfer).
 */
export const syncShipmentTracking = async (shipmentId) => {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) {
    throw new SkyNetError("Shipment not found", { code: "SHIPMENT_NOT_FOUND", statusCode: 404 });
  }

  if (!shipment.awbNumber) {
    throw new SkyNetError("Cannot query SkyNet tracking before an AWB number is assigned.", {
      code: "SKYNET_NO_AWB",
      statusCode: 400,
    });
  }

  if (TERMINAL_SHIPMENT_STATUSES.has(shipment.shipmentStatus)) {
    return { shipment, addedCount: 0, skippedTerminal: true };
  }

  const cfg = await getSkyNetRuntimeConfig();
  const correlationId = generateCorrelationId("TRK");

  // Single-shipment Tracking Download (FileType=2, Action=Download) is strictly read-only.
  // SkyNet's service_ffdx.asmx validates the account's live developer credentials in the SOAP envelope.
  const hasLiveReadOnlyCreds = Boolean(
    process.env.SKYNET_DEVELOPER_USERNAME &&
      process.env.SKYNET_DEVELOPER_PASSWORD &&
      process.env.SKYNET_ENTITY_ID &&
      process.env.SKYNET_ENTITY_PIN
  );
  const trackCfg =
    cfg.environment === "sandbox" && hasLiveReadOnlyCreds
      ? {
          ...cfg,
          username: String(process.env.SKYNET_DEVELOPER_USERNAME).trim(),
          password: String(process.env.SKYNET_DEVELOPER_PASSWORD).trim(),
          entityId: String(process.env.SKYNET_ENTITY_ID).trim(),
          entityPin: String(process.env.SKYNET_ENTITY_PIN).trim(),
        }
      : cfg;

  const xmlStream = buildTrackingDownloadXmlStream({
    awbNumber: shipment.awbNumber,
    internalReference: shipment.internalReference,
    config: trackCfg,
  });

  const soapRes = await withSafeRetry(
    () =>
      invokeFfdxSoapOperation({
        opSpec: VERIFIED_FFDX_OPERATIONS.WS_DATA_TRANSFER,
        xmlStream,
        correlationId,
        configOverride: trackCfg,
      }),
    { maxAttempts: 2, baseDelayMs: 600 }
  );

  const parsed = parseTrackingResponse({
    parsedInnerXml: soapRes.parsedInnerXml,
    correlationId,
  });

  return applyTrackingEventsToShipment(shipment, parsed.events, parsed.estimatedDeliveryAt);
};

/**
 * Background tracking poll sweep: only polls active, booked, non-terminal shipments due for a check.
 */
export const pollDueShipmentsTracking = async (limit = 15) => {
  const cfg = await getSkyNetRuntimeConfig();
  if (!cfg.enabled || !cfg.xmlSchemaVerified) {
    return { polled: 0, skippedReason: "SkyNet disabled or XML schema unverified" };
  }

  const now = new Date();
  const due = await Shipment.find({
    isActive: true,
    bookingStatus: "booked",
    awbNumber: { $ne: "" },
    shipmentStatus: { $nin: Array.from(TERMINAL_SHIPMENT_STATUSES) },
    $or: [{ nextTrackPollAt: null }, { nextTrackPollAt: { $lte: now } }],
  })
    .sort({ lastTrackedAt: 1 })
    .limit(limit);

  let polled = 0;
  let errors = 0;
  for (const s of due) {
    try {
      await syncShipmentTracking(s._id);
      polled += 1;
    } catch (err) {
      errors += 1;
      s.lastTrackedAt = new Date();
      s.nextTrackPollAt = new Date(Date.now() + cfg.trackingPollIntervalMinutes * 60 * 1000);
      await s.save().catch(() => {});
    }
  }
  return { polled, errors };
};

