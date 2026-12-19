import Shipment from "../../../../models/Shipment.js";
import {
  VERIFIED_CUSTOMER_OPERATIONS,
  getSkyNetRuntimeConfig,
} from "../client/endpoint.config.js";
import { invokeFfdxSoapOperation, generateCorrelationId } from "../client/soap.client.js";
import { buildBookCollectionXmlStream } from "../builders/booking.builder.js";
import { parseCollectionResponse } from "../parsers/response.parser.js";
import { SkyNetError, SkyNetValidationError, redactSensitiveData } from "../utils/error.handler.js";
import { EVENTS } from "../../../../utils/eventConstants.js";
import { notifyAdminsShippingEvent } from "../../../../services/realtimeService.js";

/**
 * Books a courier collection pickup via SkyNet FFDX (BookCollection).
 * Prevents duplicate collection bookings for the same shipment.
 */
export const bookShipmentCollection = async ({
  shipmentId,
  scheduledDate,
  timeWindow = "",
  packageCount = null,
  collectionAddress = null,
  actor = null,
}) => {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) {
    throw new SkyNetError("Shipment not found", { code: "SHIPMENT_NOT_FOUND", statusCode: 404 });
  }

  if (shipment.bookingStatus !== "booked" || !shipment.awbNumber) {
    throw new SkyNetValidationError(
      "Cannot request collection before the shipment is successfully booked with a SkyNet AWB."
    );
  }

  if (["confirmed", "requested"].includes(shipment.collection?.status)) {
    throw new SkyNetValidationError(
      `Collection is already ${shipment.collection.status} (ref: ${shipment.collection.referenceNumber || "pending"}). Duplicate collection requests are blocked.`
    );
  }

  if (!scheduledDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(scheduledDate).trim())) {
    throw new SkyNetValidationError("A valid collection date (YYYY-MM-DD) is required.");
  }

  const cfg = await getSkyNetRuntimeConfig();
  const correlationId = generateCorrelationId("COL");
  const resolvedAddr = collectionAddress || shipment.sender;
  const resolvedPkgCount = Math.max(1, Number(packageCount || shipment.packageCount || 1));

  shipment.collection = {
    status: "requested",
    referenceNumber: "",
    address: resolvedAddr,
    scheduledDate: String(scheduledDate).trim(),
    timeWindow: String(timeWindow || "").trim(),
    packageCount: resolvedPkgCount,
    bookedAt: null,
    lastError: "",
  };
  await shipment.save();

  try {
    const xmlStream = buildBookCollectionXmlStream({
      shipment,
      collectionAddress: resolvedAddr,
      scheduledDate: String(scheduledDate).trim(),
      timeWindow: String(timeWindow || "").trim(),
      packageCount: resolvedPkgCount,
      config: cfg,
    });

    const soapRes = await invokeFfdxSoapOperation({
      opSpec: VERIFIED_CUSTOMER_OPERATIONS.UPLOAD_BOOKING,
      xmlStream,
      correlationId,
      configOverride: cfg,
    });

    const parsed = parseCollectionResponse({
      parsedInnerXml: soapRes.parsedInnerXml,
      correlationId,
    });

    if (!parsed.collectionRef) {
      throw new SkyNetError("SkyNet did not return a collection confirmation reference.", {
        code: "SKYNET_COLLECTION_NO_REF",
        statusCode: 502,
        correlationId,
      });
    }

    shipment.collection.status = "confirmed";
    shipment.collection.referenceNumber = parsed.collectionRef;
    shipment.collection.bookedAt = new Date();
    shipment.collection.lastError = "";
    if (shipment.shipmentStatus === "Booked") {
      shipment.shipmentStatus = "Collection Scheduled";
    }
    shipment.auditLog.push({
      action: "collection_booked",
      actorId: actor?._id || null,
      actorName: actor?.name || "Admin",
      actorRole: actor?.role || "admin",
      reason: `Collection scheduled for ${scheduledDate}`,
      metadata: { collectionRef: parsed.collectionRef, correlationId },
    });
    await shipment.save();

    await notifyAdminsShippingEvent({
      eventName: EVENTS.SHIPMENT_COLLECTION_CONFIRMED,
      shipment,
      title: "SkyNet Collection Confirmed",
      message: `Collection ${parsed.collectionRef} confirmed for order #${shipment.orderNumber} (AWB: ${shipment.awbNumber}).`,
    });

    return shipment;
  } catch (err) {
    shipment.collection.status = "failed";
    shipment.collection.lastError = redactSensitiveData(err?.message || "Collection request failed");
    shipment.auditLog.push({
      action: "collection_failed",
      actorId: actor?._id || null,
      actorName: actor?.name || "Admin",
      actorRole: actor?.role || "admin",
      reason: shipment.collection.lastError,
      metadata: { correlationId, code: err?.code || "" },
    });
    await shipment.save();
    throw err;
  }
};

