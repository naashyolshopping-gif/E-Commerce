import { buildXmlFragment } from "../parsers/soap.parser.js";
import { buildFfdxAccessRequestNode } from "../client/authentication.js";
import { SKYNET_FILE_TYPES } from "../client/endpoint.config.js";

const XML_HEADER = '<?xml version="1.0" encoding="ISO-8859-1" ?>';

/**
 * Formats YYYY-MM-DD into SkyNet's verified Book Collection CollectionDate format:
 *   yyyy/MM/dd 00:00:00 (e.g. 2026/12/20 00:00:00)
 */
const formatCollectionDate = (rawDate) => {
  const clean = String(rawDate || "").trim();
  if (/^\d{4}\/\d{2}\/\d{2}/.test(clean)) {
    return clean.includes(" ") ? clean : `${clean} 00:00:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
    return `${clean.slice(0, 10).replace(/-/g, "/")} 00:00:00`;
  }
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}/${mm}/${dd} 00:00:00`;
};

const parseTimeWindow = (timeWindow = "09:00-17:00") => {
  const parts = String(timeWindow || "")
    .split("-")
    .map((s) => s.trim());
  const ready = /^\d{2}:\d{2}$/.test(parts[0] || "") ? parts[0] : "09:00";
  const close = /^\d{2}:\d{2}$/.test(parts[1] || "") ? parts[1] : "17:00";
  return { readyTime: ready, collectByTime: close };
};

/**
 * Builds the verbatim FFDX v12 xmlStream for Book Collection:
 *   Endpoint: service_customer.asmx -> UploadBooking
 *   AccessRequest: FileType = 4, Action = "upload"
 *   Collection: Weight MUST be supplied in GRAMS (per GETOnline v12 spec).
 */
export const buildBookCollectionXmlStream = ({
  shipment,
  collectionAddress,
  scheduledDate,
  timeWindow = "09:00-17:00",
  packageCount,
  pickupLocation = "Reception",
  specialInstructions = "NA",
  requestVehicle = "Van",
  config,
}) => {
  const addr = collectionAddress || shipment.sender || {};
  const { readyTime, collectByTime } = parseTimeWindow(timeWindow);
  const weightGrams = Math.max(1, Math.round(Number(shipment.totalWeightKg || 0.5) * 1000));
  const pieces = Math.max(1, Number(packageCount || shipment.packageCount || 1));

  const payload = {
    WSGET: {
      AccessRequest: buildFfdxAccessRequestNode({
        fileType: SKYNET_FILE_TYPES.JOB_COLLECTION_UPLOAD,
        action: "upload",
        config,
      }),
      Collection: {
        CollectionDate: formatCollectionDate(scheduledDate),
        ReadyTime: readyTime,
        CollectByTime: collectByTime,
        PickupLocation: String(pickupLocation || "Reception").slice(0, 75),
        CompanyName: String(addr.companyName || "NAASHYOL").slice(0, 75),
        ContactName: String(addr.contactName || "Dispatch").slice(0, 25),
        ContactNumber: String(addr.phone || "").slice(0, 20),
        Email: String(addr.email || "").slice(0, 50),
        AddressStreet: [addr.addressLine1, addr.addressLine2].filter(Boolean).join(", ").slice(0, 150),
        AddressState: String(addr.state || addr.city || "").slice(0, 50),
        AddressCity: String(addr.city || "").slice(0, 50),
        AddressPostalCode: String(addr.postalCode || "00000").slice(0, 15),
        SpecialInstructions: String(specialInstructions || "NA").slice(0, 4000),
        ServiceType: String(shipment.serviceCode || config.defaultServiceCode || "").slice(0, 15),
        NoOfItems: 1,
        NoofOfPieces: pieces,
        Weight: String(weightGrams), // Weight in grams per official FFDX v12 doc
        RequestVehicle: String(requestVehicle || "Van").slice(0, 20),
        DestinationLocationID: String(shipment.receiver?.countryCode || "").slice(0, 10),
        DestinationLocationName: String(shipment.receiver?.city || shipment.receiver?.country || "").slice(0, 100),
        AdditionalInfo: `AWB: ${shipment.awbNumber || ""} | Ref: ${shipment.internalReference || ""}`.slice(0, 4000),
        CountryCode: String(addr.countryCode || "AE").slice(0, 4),
        CashValue: shipment.isCod ? Number(shipment.codAmount || 0).toFixed(2) : "0",
      },
    },
  };

  return `${XML_HEADER}${buildXmlFragment(payload)}`;
};
