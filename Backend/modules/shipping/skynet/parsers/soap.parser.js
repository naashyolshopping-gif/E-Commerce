import { XMLParser, XMLBuilder } from "fast-xml-parser";
import { SkyNetError, SkyNetSoapFaultError } from "../utils/error.handler.js";

/**
 * XXE-safe XML parser configured with strict external entity and DOCTYPE blocking.
 * Rejects any XML payload containing <!DOCTYPE or <!ENTITY declarations before parsing.
 */
const DANGEROUS_XML_PATTERN = /<!(?:DOCTYPE|ENTITY)\b/i;

const safeParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: false, // Prevents entity expansion / XXE attacks
  allowBooleanAttributes: false,
});

const safeBuilder = new XMLBuilder({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  format: false,
  suppressEmptyNode: false,
});

export const escapeXml = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

/**
 * Decodes ONLY the 5 safe XML 1.0 predefined character entities (never custom/external DTD entities).
 * Used safely on SOAP *Result text after XXE-safe envelope parsing.
 */
export const unescapeSafeXmlEntities = (str) =>
  String(str ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

export const assertSafeXml = (xmlString, correlationId = "") => {
  if (typeof xmlString !== "string" || !xmlString.trim()) {
    throw new SkyNetError("Empty XML payload received from SkyNet", {
      code: "SKYNET_EMPTY_XML",
      statusCode: 502,
      correlationId,
    });
  }
  if (DANGEROUS_XML_PATTERN.test(xmlString)) {
    throw new SkyNetError("Rejected unsafe XML containing DOCTYPE or ENTITY declarations", {
      code: "SKYNET_UNSAFE_XML_XXE",
      statusCode: 502,
      correlationId,
    });
  }
};

export const parseXmlSafe = (xmlString, correlationId = "") => {
  assertSafeXml(xmlString, correlationId);
  try {
    return safeParser.parse(xmlString);
  } catch (err) {
    throw new SkyNetError(`Invalid XML received from SkyNet: ${err.message}`, {
      code: "SKYNET_XML_PARSE_ERROR",
      statusCode: 502,
      correlationId,
    });
  }
};

export const buildXmlFragment = (obj) => safeBuilder.build(obj);

/**
 * Builds a SOAP 1.1 envelope conforming strictly to verified FFDX WSDL targetNamespace="http://www.ffdx.net/".
 * All parameters are XML-escaped so embedded xmlStream is safely serialized as s:string.
 */
export const buildFfdxSoap11Envelope = ({
  operation,
  namespace = "http://www.ffdx.net/",
  params = {},
}) => {
  const paramXml = Object.entries(params)
    .filter(([, val]) => val !== undefined && val !== null)
    .map(([key, val]) => `<${key}>${escapeXml(val)}</${key}>`)
    .join("");

  return (
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ` +
    `xmlns:xsd="http://www.w3.org/2001/XMLSchema" ` +
    `xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">` +
    `<soap:Body>` +
    `<${operation} xmlns="${escapeXml(namespace)}">` +
    paramXml +
    `</${operation}>` +
    `</soap:Body>` +
    `</soap:Envelope>`
  );
};

/**
 * Unwraps a SOAP 1.1 / 1.2 response from FFDX WSDL operations and detects SOAP Faults.
 * Verified WSDL result tags:
 *  - UploadBooking -> UploadBookingResponse.UploadBookingResult
 *  - UploadCMawbWithLabelToServer -> UploadCMawbWithLabelToServerResponse.UploadCMawbWithLabelToServerResult
 *  - FinaliseShipment -> FinaliseShipmentResponse.FinaliseShipmentResult
 *  - GetShipmentNobyReferences -> GetShipmentNobyReferencesResponse.GetShipmentNobyReferencesResult
 *  - WSDataTransfer -> WSDataTransferResponse.WSDataTransferResult
 */
export const unwrapSoapResponse = (rawXml, operation, correlationId = "") => {
  const parsed = parseXmlSafe(rawXml, correlationId);
  const envelope = parsed?.Envelope;
  const body = envelope?.Body;

  if (!body) {
    throw new SkyNetError("Missing SOAP Body in SkyNet response", {
      code: "SKYNET_INVALID_SOAP_ENVELOPE",
      statusCode: 502,
      correlationId,
    });
  }

  if (body.Fault) {
    const faultCode =
      body.Fault.faultcode ||
      body.Fault.Code?.Value ||
      "SOAP_FAULT";
    const faultString =
      body.Fault.faultstring ||
      body.Fault.Reason?.Text ||
      "SkyNet SOAP service returned a fault";
    throw new SkyNetSoapFaultError(faultString, {
      faultCode: String(faultCode),
      faultString: String(faultString),
      correlationId,
    });
  }

  const responseNode = body[`${operation}Response`];
  const resultKey = `${operation}Result`;

  if (responseNode === undefined) {
    throw new SkyNetError(`Expected SOAP response element "${operation}Response" not found in response`, {
      code: "SKYNET_UNEXPECTED_SOAP_RESULT",
      statusCode: 502,
      correlationId,
    });
  }

  // ASMX returns a self-closing <OperationResponse /> when the method returns null/empty string
  const rawResult =
    responseNode && typeof responseNode === "object" ? responseNode[resultKey] : "";

  const rawResultString = typeof rawResult === "string" ? rawResult : String(rawResult ?? "");
  const resultString = unescapeSafeXmlEntities(rawResultString).trim();

  // Detect FFDX pipe-delimited error strings such as "|1|Access denied. Invalid Developer Credentials."
  const pipeErrMatch = resultString.match(/^\|(-?\d+)\|(.+)$/s);
  if (pipeErrMatch) {
    const errNum = pipeErrMatch[1];
    const errText = pipeErrMatch[2].trim();
    const isAuthErr = /access denied|invalid developer|unauthorized|authentication/i.test(errText);
    throw new SkyNetError(`SkyNet FFDX Error (${errNum}): ${errText}`, {
      code: isAuthErr ? "SKYNET_AUTH_DENIED" : `SKYNET_FFDX_ERROR_${errNum}`,
      statusCode: isAuthErr ? 401 : 422,
      correlationId,
      details: { ffdxErrorCode: errNum, ffdxMessage: errText },
    });
  }

  let parsedInnerXml = null;
  if (resultString.startsWith("<")) {
    parsedInnerXml = parseXmlSafe(resultString, correlationId);
  }

  return {
    operation,
    rawResult: resultString,
    parsedInnerXml,
  };
};
