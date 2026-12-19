import crypto from "crypto";
import { buildXmlFragment } from "../parsers/soap.parser.js";
import { buildFfdxAccessRequestNode } from "../client/authentication.js";
import { SKYNET_FILE_TYPES } from "../client/endpoint.config.js";

const XML_HEADER = '<?xml version="1.0" encoding="ISO-8859-1" ?>';

/**
 * Builds the verbatim FFDX v12 xmlStream for Download Price:
 *   Endpoint: service_ffdx.asmx -> WSDataTransfer
 *   AccessRequest: FileType = 5, Action = "getprice"
 *   RateReq: Weight MUST be in GRAMS (per official GETOnline v12 spec).
 */
export const buildDownloadPriceXmlStream = ({
  fromType = "L",
  fromName = "",
  destinationType = "L",
  destinationName = "",
  weightKg,
  serviceCode = "EN",
  currency = "AED",
  customsValue = null,
  config,
}) => {
  const weightGrams = Math.max(1, Math.round(Number(weightKg || 0) * 1000));
  const payload = {
    WSGET: {
      AccessRequest: buildFfdxAccessRequestNode({
        fileType: SKYNET_FILE_TYPES.DOWNLOAD_PRICING,
        action: "getprice",
        config,
      }),
      RateReq: {
        FromType: String(fromType || "L").toUpperCase() === "C" ? "C" : "L",
        FromName: String(fromName || "").slice(0, 150),
        DestinationType: String(destinationType || "L").toUpperCase() === "C" ? "C" : "L",
        DestinationName: String(destinationName || "").slice(0, 150),
        Serv: String(serviceCode || config.defaultServiceCode || "EN").slice(0, 5),
        CurrencyCode: String(currency || config.defaultCurrency || "AED").toUpperCase().slice(0, 3),
        Weight: String(weightGrams), // grams
        ...(customsValue != null && Number(customsValue) > 0
          ? {
              CustomsValue: Number(customsValue).toFixed(2),
              CustomsValueCurrencyCode: String(currency || config.defaultCurrency || "AED").toUpperCase().slice(0, 3),
            }
          : {}),
      },
    },
  };
  return `${XML_HEADER}${buildXmlFragment(payload)}`;
};

/**
 * Builds the verbatim FFDX v12 xmlStream for Single-Shipment Tracking Download:
 *   Endpoint: service_ffdx.asmx -> WSDataTransfer
 *   AccessRequest: FileType = 2, Action = "Download"
 *   (No acknowledgement confirmation required for single-shipment real-time query)
 */
export const buildTrackingDownloadXmlStream = ({ awbNumber, config }) => {
  const payload = {
    WSGET: {
      AccessRequest: buildFfdxAccessRequestNode({
        fileType: SKYNET_FILE_TYPES.DOWNLOAD_TRACKING,
        action: "Download",
        config,
      }),
      ReferenceNumber: String(awbNumber || "").trim(),
      ShowAltRef: "Y",
    },
  };
  return `${XML_HEADER}${buildXmlFragment(payload)}`;
};

/**
 * Official SkyNet FFDX Appendix A4 EventCode -> NAASHYOL Normalized Shipment Status map.
 * Verified verbatim from GETOnline v12 Appendix A4 (Event Code).
 */
const A4_DELIVERED_CODES = new Set([1, 350]);
const A4_OUT_FOR_DELIVERY_CODES = new Set([15, 262]);
const A4_PICKED_UP_CODES = new Set([2, 1558, 1579]);
const A4_COLLECTION_SCHEDULED_CODES = new Set([411, 420]);
const A4_BOOKED_CODES = new Set([66, 90, 91, 1001]);
const A4_CANCELLED_CODES = new Set([352, 421]);
const A4_RETURNED_CODES = new Set([45, 56, 87, 1565, 1566]);
const A4_CUSTOMS_CODES = new Set([
  8, 9, 10, 37, 52, 54, 55, 62, 63, 94, 125, 126, 127, 136, 169, 170,
  317, 433, 438, 439, 440, 500, 501, 1253, 1556, 1557, 1568,
]);
const A4_IN_TRANSIT_CODES = new Set([
  3, 4, 14, 23, 48, 84, 92, 101, 162, 163, 164, 165, 166, 168, 254,
  259, 260, 261, 339, 444, 496, 1005, 1006, 1029,
]);
const A4_EXCEPTION_CODES = new Set([
  11, 16, 17, 18, 19, 20, 24, 38, 39, 43, 44, 46, 50, 51, 53, 58, 60,
  64, 65, 74, 80, 81, 82, 83, 85, 93, 97, 98, 100, 102, 104, 106, 107,
  111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 123, 124,
  129, 130, 131, 132, 133, 134, 142, 143, 144, 145, 161, 171, 246, 247,
  255, 287, 296, 298, 306, 371, 434, 498, 1577,
]);

export const mapProviderTrackingEventToStatus = (providerCode = "", providerDescription = "") => {
  const numCode = Number(providerCode);
  if (Number.isInteger(numCode) && numCode > 0) {
    if (A4_DELIVERED_CODES.has(numCode)) return "Delivered";
    if (A4_RETURNED_CODES.has(numCode)) return "Returned";
    if (A4_CANCELLED_CODES.has(numCode)) return "Cancelled";
    if (A4_OUT_FOR_DELIVERY_CODES.has(numCode)) return "Out for Delivery";
    if (A4_CUSTOMS_CODES.has(numCode)) return "Customs Clearance";
    if (A4_EXCEPTION_CODES.has(numCode)) return "Delivery Exception";
    if (A4_PICKED_UP_CODES.has(numCode)) return "Picked Up";
    if (A4_COLLECTION_SCHEDULED_CODES.has(numCode)) return "Collection Scheduled";
    if (A4_BOOKED_CODES.has(numCode)) return "Booked";
    if (A4_IN_TRANSIT_CODES.has(numCode)) return "In Transit";
  }

  // Fallback descriptive check for informational/unlisted event codes
  const desc = String(providerDescription || "").trim().toLowerCase();
  if (desc.includes("proof of delivery") || desc === "delivered" || desc.startsWith("delivered ")) {
    return "Delivered";
  }
  if (desc.includes("returned to sender") || desc.includes("return in progress") || desc.includes("returned to sending")) {
    return "Returned";
  }
  if (desc.includes("cancellation") || desc.includes("cancelled")) return "Cancelled";
  if (desc.includes("out for delivery")) return "Out for Delivery";
  if (desc.includes("customs") || desc.includes("clearance") || desc.includes("kyc")) return "Customs Clearance";
  if (desc.includes("on hold") || desc.includes("not delivered") || desc.includes("attempted delivery") || desc.includes("unable to locate") || desc.includes("damaged")) {
    return "Delivery Exception";
  }
  if (desc.includes("collection") || desc.includes("collected")) return "Picked Up";
  return "In Transit";
};

export const buildTrackingEventKey = ({ providerCode = "", providerDescription = "", location = "", eventAt }) => {
  const iso = eventAt instanceof Date ? eventAt.toISOString() : new Date(eventAt).toISOString();
  const raw = `${String(providerCode).trim().toUpperCase()}|${String(providerDescription).trim().toLowerCase()}|${String(location).trim().toLowerCase()}|${iso}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 32);
};
