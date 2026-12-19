import axios from "axios";
import crypto from "crypto";
import winston from "winston";
import {
  FFDX_SOAP_NAMESPACE,
  getSkyNetRuntimeConfig,
  validateSkyNetConfig,
} from "./endpoint.config.js";
import { assertSkyNetAuthenticatedConfig, buildFfdxSoapAuthParams } from "./authentication.js";
import { buildFfdxSoap11Envelope, unwrapSoapResponse } from "../parsers/soap.parser.js";
import {
  SkyNetError,
  SkyNetUncertainBookingError,
  redactSensitiveData,
} from "../utils/error.handler.js";

const logger = winston.createLogger({
  level: process.env.SKYNET_LOG_LEVEL || "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  defaultMeta: { module: "shipping:skynet" },
  transports: [new winston.transports.Console()],
});

export const generateCorrelationId = (prefix = "SKY") =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

const NETWORK_UNCERTAIN_CODES = new Set([
  "ECONNABORTED",
  "ETIMEDOUT",
  "ECONNRESET",
  "EPIPE",
  "ERR_SOCKET_CLOSED",
]);

const MUTATING_BOOKING_OPERATIONS = new Set([
  "UploadBooking",
  "UploadCMawbWithLabelToServer",
  "FinaliseShipment",
]);

/**
 * Executes a verified SOAP 1.1 call against SkyNet FFDX web services.
 * - Uses verified namespace http://www.ffdx.net/ and exact SOAPAction header
 * - Redacts all credentials before structured logging
 * - Distinguishes pre-connection failures vs post-transmit network timeouts (UncertainBookingError)
 */
export const invokeFfdxSoapOperation = async ({
  opSpec,
  xmlStream,
  correlationId = generateCorrelationId(),
  configOverride = null,
  requireXmlSchema = true,
}) => {
  const cfg = configOverride || (await getSkyNetRuntimeConfig());
  assertSkyNetAuthenticatedConfig(cfg, opSpec.operation, { requireXmlSchema });

  const endpointUrl =
    opSpec.service === "customer" ? cfg.customerServiceUrl : cfg.ffdxServiceUrl;
  const envelope = buildFfdxSoap11Envelope({
    operation: opSpec.operation,
    namespace: FFDX_SOAP_NAMESPACE,
    params: buildFfdxSoapAuthParams(cfg, xmlStream),
  });

  const startedAt = Date.now();
  logger.info("skynet.soap.request", {
    correlationId,
    operation: opSpec.operation,
    soapAction: opSpec.soapAction,
    endpointUrl,
    environment: cfg.environment,
    payloadBytes: Buffer.byteLength(envelope, "utf8"),
  });

  try {
    const response = await axios.post(endpointUrl, envelope, {
      timeout: cfg.timeoutMs,
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        SOAPAction: `"${opSpec.soapAction}"`,
        "X-Correlation-Id": correlationId,
      },
      responseType: "text",
      validateStatus: () => true, // Inspect HTTP 500 SOAP Faults explicitly
    });

    const durationMs = Date.now() - startedAt;

    if (response.status >= 400) {
      const rawBody = typeof response.data === "string" ? response.data : "";
      if (rawBody.includes("Fault")) {
        // Parse and throw structured SkyNetSoapFaultError
        unwrapSoapResponse(rawBody, opSpec.operation, correlationId);
      }
      logger.error("skynet.soap.http_error", {
        correlationId,
        operation: opSpec.operation,
        status: response.status,
        durationMs,
        bodySnippet: redactSensitiveData(rawBody.slice(0, 400)),
      });
      throw new SkyNetError(`SkyNet HTTP ${response.status} error on ${opSpec.operation}`, {
        code: `SKYNET_HTTP_${response.status}`,
        statusCode: response.status >= 500 ? 502 : response.status,
        retryable: response.status >= 500 && !MUTATING_BOOKING_OPERATIONS.has(opSpec.operation),
        correlationId,
      });
    }

    const unwrapped = unwrapSoapResponse(response.data, opSpec.operation, correlationId);
    logger.info("skynet.soap.response", {
      correlationId,
      operation: opSpec.operation,
      status: response.status,
      durationMs,
      resultLength: unwrapped.rawResult.length,
    });

    return {
      ...unwrapped,
      correlationId,
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    if (err instanceof SkyNetError) {
      logger.error("skynet.soap.error", {
        correlationId,
        operation: opSpec.operation,
        code: err.code,
        soapFault: err.soapFault,
        durationMs,
        message: redactSensitiveData(err.message),
      });
      throw err;
    }

    const errCode = err?.code || "";
    const isMutating = MUTATING_BOOKING_OPERATIONS.has(opSpec.operation);
    const isUncertainNetworkFailure = isMutating && NETWORK_UNCERTAIN_CODES.has(errCode);

    logger.error("skynet.soap.transport_error", {
      correlationId,
      operation: opSpec.operation,
      errCode,
      durationMs,
      isUncertainNetworkFailure,
      message: redactSensitiveData(err?.message || "Transport error"),
    });

    if (isUncertainNetworkFailure) {
      throw new SkyNetUncertainBookingError(
        `Network timeout/reset (${errCode}) during ${opSpec.operation}. Booking outcome is UNKNOWN — reconcile via GetShipmentNobyReferences before retrying.`,
        { correlationId, originalError: errCode }
      );
    }

    throw new SkyNetError(`SkyNet transport error (${errCode || "NETWORK"}): ${redactSensitiveData(err?.message || "")}`, {
      code: errCode || "SKYNET_TRANSPORT_ERROR",
      statusCode: 502,
      retryable: !isMutating,
      correlationId,
    });
  }
};

/**
 * Live WSDL connectivity probe (read-only GET ?WSDL). Never submits any booking or shipment.
 */
export const probeSkyNetEndpointsHealth = async () => {
  const cfg = await getSkyNetRuntimeConfig(true);
  const validation = validateSkyNetConfig(cfg);
  const correlationId = generateCorrelationId("HLTH");

  const probeUrl = async (label, baseUrl) => {
    if (!baseUrl) {
      return { label, url: "", reachable: false, status: null, error: "Endpoint URL not configured" };
    }
    const wsdlUrl = baseUrl.includes("?WSDL") ? baseUrl : `${baseUrl}?WSDL`;
    const t0 = Date.now();
    try {
      const res = await axios.get(wsdlUrl, {
        timeout: Math.min(cfg.timeoutMs, 10000),
        responseType: "text",
        validateStatus: () => true,
      });
      const body = typeof res.data === "string" ? res.data : "";
      const isValidWsdl = res.status === 200 && body.includes("wsdl:definitions") && body.includes(FFDX_SOAP_NAMESPACE);
      return {
        label,
        url: baseUrl,
        reachable: res.status === 200,
        wsdlVerified: isValidWsdl,
        status: res.status,
        latencyMs: Date.now() - t0,
        error: isValidWsdl ? "" : `HTTP ${res.status} (WSDL check ${isValidWsdl ? "ok" : "failed"})`,
      };
    } catch (err) {
      return {
        label,
        url: baseUrl,
        reachable: false,
        wsdlVerified: false,
        status: null,
        latencyMs: Date.now() - t0,
        error: redactSensitiveData(err?.message || "Connection failed"),
      };
    }
  };

  const [customerService, ffdxService] = await Promise.all([
    probeUrl("FFDX_Webservice_Customer", cfg.customerServiceUrl),
    probeUrl("FFDX_Webservice_FFDX", cfg.ffdxServiceUrl),
  ]);

  return {
    correlationId,
    checkedAt: new Date().toISOString(),
    environment: cfg.environment,
    enabled: cfg.enabled,
    autoBookingEnabled: cfg.autoBookingEnabled,
    apiVersion: cfg.apiVersion,
    readiness: validation,
    endpoints: {
      customerService,
      ffdxService,
    },
  };
};

