import { SkyNetError } from "../utils/error.handler.js";
import { getServiceTypeName } from "../client/endpoint.config.js";

/**
 * Verbatim FFDX v12 XML response parsers matching official GETOnline v12 documentation:
 *  - Shipment Upload: <WSGET><Status><StatusUpdate>0|-1</StatusUpdate><Error/><CMSID/><CC><CCConnote/><BookingNumber/><CCSenderRef1/></CC></Status></WSGET>
 *  - Download Price:  <WSGET><Price><Currency/><Basic/><Tax/><FS/><Total/><Priced/></Price></WSGET>
 *  - Book Collection: <WSGET><Collection><JobID/><StatusUpdate>0|-1</StatusUpdate><Error/></Collection></WSGET>
 *  - Tracking:        <WSGET><Event><ReferenceNumber/><EventDateTime/><EventUTCDateTime/><EventID/><EventName/><Remarks/><UpdateEntityLocationName/><UpdateEntityCountry/><EventLocation/><PodURL/></Event></WSGET>
 */
const asArray = (val) => {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
};

const deepFindFirst = (obj, candidateKeys) => {
  if (!obj || typeof obj !== "object") return undefined;
  const lowerSet = new Set(candidateKeys.map((k) => k.toLowerCase()));
  const queue = [obj];
  const visited = new Set();
  while (queue.length > 0) {
    const curr = queue.shift();
    if (!curr || typeof curr !== "object" || visited.has(curr)) continue;
    visited.add(curr);
    for (const [k, v] of Object.entries(curr)) {
      if (lowerSet.has(k.toLowerCase()) && v !== undefined && v !== null && v !== "") {
        return v;
      }
      if (v && typeof v === "object") {
        queue.push(v);
      }
    }
  }
  return undefined;
};

const extractProviderErrors = (parsedInnerXml) => {
  if (!parsedInnerXml || typeof parsedInnerXml !== "object") return [];
  const errVal = deepFindFirst(parsedInnerXml, [
    "Error",
    "ErrorMessage",
    "ErrorDescription",
    "ErrorDesc",
    "ErrMsg",
    "FaultString",
  ]);
  if (!errVal) return [];
  return asArray(errVal)
    .map((e) => (typeof e === "object" ? e.Message || e.Description || JSON.stringify(e) : String(e)))
    .filter((s) => s && s.trim() && s.trim() !== "0");
};

export const parseBookingOrShipmentResponse = ({ rawResult, parsedInnerXml, correlationId = "" }) => {
  const wsget = parsedInnerXml?.WSGET || parsedInnerXml || {};
  const statusNode = wsget.Status || deepFindFirst(parsedInnerXml, ["Status"]) || {};
  const ccNode = Array.isArray(statusNode.CC) ? statusNode.CC[0] : (statusNode.CC || wsget.CC || {});

  const statusUpdateRaw = statusNode.StatusUpdate ?? deepFindFirst(parsedInnerXml, ["StatusUpdate"]);
  const statusUpdate = statusUpdateRaw !== undefined && statusUpdateRaw !== "" ? Number(statusUpdateRaw) : null;
  const errors = extractProviderErrors(parsedInnerXml);

  const awbNumber = String(
    ccNode?.CCConnote ||
      deepFindFirst(parsedInnerXml, ["CCConnote", "ShipmentNumber", "ShipmentNo", "ConnoteNumber", "AWB"]) ||
      ""
  ).trim();

  const providerReference = String(
    ccNode?.BookingNumber ||
      statusNode?.CMSID ||
      deepFindFirst(parsedInnerXml, ["BookingNumber", "CMSID", "BookingReference", "ReferenceNo"]) ||
      ""
  ).trim();

  const echoedSenderRef = String(
    ccNode?.CCSenderRef1 || deepFindFirst(parsedInnerXml, ["CCSenderRef1", "CustomerReference"]) || ""
  ).trim();

  // Official v12 rule: StatusUpdate === -1 indicates failure; 0 indicates success
  if (statusUpdate === -1 || (errors.length > 0 && !awbNumber)) {
    throw new SkyNetError(
      `SkyNet rejected shipment request: ${errors.join("; ") || `StatusUpdate=${statusUpdate}`}`,
      {
        code: "SKYNET_PROVIDER_REJECTED",
        statusCode: 422,
        correlationId,
        details: { statusUpdate, errors },
      }
    );
  }

  return {
    statusUpdate,
    awbNumber,
    providerReference,
    echoedSenderRef,
    cmsId: String(statusNode?.CMSID || "").trim(),
    errors,
    hasData: Boolean(awbNumber || providerReference),
    rawLength: String(rawResult || "").length,
  };
};

export const parseRateResponse = ({ parsedInnerXml, serviceCode = "", correlationId = "" }) => {
  const errors = extractProviderErrors(parsedInnerXml);
  if (errors.length > 0) {
    throw new SkyNetError(`SkyNet rate inquiry error: ${errors.join("; ")}`, {
      code: "SKYNET_RATE_ERROR",
      statusCode: 422,
      correlationId,
      details: { errors },
    });
  }

  const wsget = parsedInnerXml?.WSGET || parsedInnerXml || {};
  const priceNodes = asArray(wsget.Price || deepFindFirst(parsedInnerXml, ["Price"]));

  const rates = priceNodes
    .filter((n) => n && typeof n === "object")
    .map((n) => {
      const currency = String(n.Currency || n.CurrencyCode || "").trim().toUpperCase();
      const baseAmount = Number(n.Basic ?? n.BaseRate ?? 0);
      const taxAmount = Number(n.Tax ?? 0);
      const fuelAmount = Number(n.FS ?? n.FuelSurcharge ?? 0);
      const totalAmount = Number(n.Total ?? (baseAmount + taxAmount + fuelAmount));
      const pricedFlag = String(n.Priced ?? "").trim();

      const surcharges = [];
      if (fuelAmount > 0) surcharges.push({ code: "FS", name: "Fuel Surcharge", amount: fuelAmount });
      if (taxAmount > 0) surcharges.push({ code: "TAX", name: "Tax", amount: taxAmount });

      const resolvedCode = String(n.Serv || n.ServiceCode || serviceCode || "").trim().toUpperCase();
      return {
        serviceCode: resolvedCode,
        serviceName: String(
          n.ServiceName || getServiceTypeName(resolvedCode) || resolvedCode || "SkyNet International"
        ).trim(),
        currency,
        baseAmount: Number.isFinite(baseAmount) ? baseAmount : 0,
        surcharges,
        totalAmount: Number.isFinite(totalAmount) ? totalAmount : 0,
        priced: pricedFlag,
        estimatedTransitDays: null, // Only populate if provider explicitly returns transit days
      };
    })
    .filter((r) => r.currency && r.totalAmount > 0);

  return { rates, rawPriceNodes: priceNodes };
};

export const parseTrackingResponse = ({ parsedInnerXml, correlationId = "" }) => {
  const errors = extractProviderErrors(parsedInnerXml);
  if (errors.length > 0) {
    throw new SkyNetError(`SkyNet tracking error: ${errors.join("; ")}`, {
      code: "SKYNET_TRACKING_ERROR",
      statusCode: 422,
      correlationId,
      details: { errors },
    });
  }

  const wsget = parsedInnerXml?.WSGET || parsedInnerXml || {};
  const eventNodes = asArray(wsget.Event || deepFindFirst(parsedInnerXml, ["Event"]));

  const events = eventNodes
    .filter((e) => e && typeof e === "object")
    .map((e) => {
      const providerCode = String(e.EventID ?? e.EventCode ?? "").trim();
      const eventName = String(e.EventName || e.EventDescription || "").trim();
      const remarks = String(e.Remarks || "").trim();
      const providerDescription = remarks && eventName && !eventName.includes(remarks)
        ? `${eventName} — ${remarks}`
        : (eventName || remarks);

      const location = String(e.EventLocation || e.UpdateEntityLocationName || "").trim();
      const city = String(e.UpdateEntityLocationName || "").trim();
      const country = String(e.UpdateEntityCountry || "").trim();
      const rawDate = e.EventUTCDateTime || e.EventDateTime || "";
      const parsedDate = rawDate ? new Date(String(rawDate).replace(/\//g, "-")) : null;
      const fallbackDate = parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate
        : (rawDate ? new Date(rawDate) : null);
      const eventAt = fallbackDate && !Number.isNaN(fallbackDate.getTime()) ? fallbackDate : null;

      return {
        providerCode,
        providerDescription,
        location: location || [city, country].filter(Boolean).join(", "),
        city,
        country,
        podUrl: String(e.PodURL || "").trim(),
        customerReference: String(e.CustomerReference || e.CutomerReference || "").trim(),
        alternateReference: String(e.AlternateReference || "").trim(),
        eventAt,
      };
    })
    .filter((e) => e.eventAt && (e.providerCode || e.providerDescription));

  return {
    events,
    estimatedDeliveryAt: null, // Official v12 Event response does not include ETA
  };
};

export const parseCollectionResponse = ({ parsedInnerXml, correlationId = "" }) => {
  const wsget = parsedInnerXml?.WSGET || parsedInnerXml || {};
  const colNode = wsget.Collection || deepFindFirst(parsedInnerXml, ["Collection"]) || {};
  const statusUpdateRaw = colNode.StatusUpdate ?? deepFindFirst(parsedInnerXml, ["StatusUpdate"]);
  const statusUpdate = statusUpdateRaw !== undefined && statusUpdateRaw !== "" ? Number(statusUpdateRaw) : null;
  const errors = extractProviderErrors(parsedInnerXml);

  const collectionRef = String(
    colNode.JobID ||
      deepFindFirst(parsedInnerXml, ["JobID", "CollectionReference", "BookingNumber"]) ||
      ""
  ).trim();

  if (statusUpdate === -1 || (errors.length > 0 && !collectionRef)) {
    throw new SkyNetError(
      `SkyNet collection booking error: ${errors.join("; ") || `StatusUpdate=${statusUpdate}`}`,
      {
        code: "SKYNET_COLLECTION_ERROR",
        statusCode: 422,
        correlationId,
        details: { statusUpdate, errors },
      }
    );
  }
  return { collectionRef, statusUpdate, errors };
};
