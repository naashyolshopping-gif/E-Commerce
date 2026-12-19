/**
 * Typed error hierarchy for SkyNet FFDX integration.
 * Explicitly separates retryable transport errors, uncertain post-transmit timeouts,
 * SOAP faults, validation/customs failures, and missing account/schema config.
 */
export class SkyNetError extends Error {
  constructor(message, {
    code = "SKYNET_ERROR",
    statusCode = 500,
    retryable = false,
    uncertainOutcome = false,
    soapFault = false,
    correlationId = "",
    details = null,
  } = {}) {
    super(message);
    this.name = "SkyNetError";
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.uncertainOutcome = uncertainOutcome;
    this.soapFault = soapFault;
    this.correlationId = correlationId;
    this.details = details;
  }
}

export class SkyNetConfigError extends SkyNetError {
  constructor(message, details = null) {
    super(message, {
      code: "SKYNET_CONFIG_INVALID",
      statusCode: 503,
      retryable: false,
      details,
    });
    this.name = "SkyNetConfigError";
  }
}

export class SkyNetSchemaNotConfirmedError extends SkyNetError {
  constructor(operation, missingSpecs = []) {
    super(
      `SkyNet operation "${operation}" is blocked until account-specific GETOnline FFDX XML schema and credentials are confirmed (set SKYNET_XML_SCHEMA_VERIFIED=true after verifying against your GETOnline Developer Documentation).`,
      {
        code: "SKYNET_SCHEMA_UNVERIFIED",
        statusCode: 503,
        retryable: false,
        details: { operation, missingSpecs },
      }
    );
    this.name = "SkyNetSchemaNotConfirmedError";
  }
}

export class SkyNetValidationError extends SkyNetError {
  constructor(message, missingFields = []) {
    super(message, {
      code: "SKYNET_VALIDATION_FAILED",
      statusCode: 400,
      retryable: false,
      details: { missingFields },
    });
    this.name = "SkyNetValidationError";
  }
}

export class SkyNetSoapFaultError extends SkyNetError {
  constructor(message, { faultCode = "", faultString = "", correlationId = "" } = {}) {
    super(message || faultString || "SkyNet SOAP Fault", {
      code: faultCode || "SKYNET_SOAP_FAULT",
      statusCode: 502,
      retryable: false,
      soapFault: true,
      correlationId,
      details: { faultCode, faultString },
    });
    this.name = "SkyNetSoapFaultError";
  }
}

export class SkyNetUncertainBookingError extends SkyNetError {
  constructor(message, { correlationId = "", originalError = "" } = {}) {
    super(
      message ||
        "Network timeout or connection drop occurred after transmitting shipment booking to SkyNet. Status marked Booking Unknown — reconcile via GetShipmentNobyReferences before retrying.",
      {
        code: "SKYNET_BOOKING_OUTCOME_UNKNOWN",
        statusCode: 504,
        retryable: false,
        uncertainOutcome: true,
        correlationId,
        details: { originalError },
      }
    );
    this.name = "SkyNetUncertainBookingError";
  }
}

/**
 * Redacts all sensitive credentials from strings or objects prior to logging or persistence.
 */
export const redactSensitiveData = (input, extraSecrets = []) => {
  const envSecrets = [
    process.env.SKYNET_DEVELOPER_PASSWORD,
    process.env.SKYNET_ENTITY_PIN,
    process.env.SKYNET_SANDBOX_PASSWORD,
    process.env.SKYNET_SANDBOX_ENTITY_PIN,
    process.env.SKYNET_API_KEY,
    ...extraSecrets,
  ].filter((s) => typeof s === "string" && s.length >= 4);

  const redactStr = (str) => {
    let out = String(str);
    // Redact XML tags carrying secrets
    out = out.replace(
      /(<(?:Password|EntityPIN|ApiKey|APIKey|Secret|Token|Authorization)[^>]*>)([\s\S]*?)(<\/(?:Password|EntityPIN|ApiKey|APIKey|Secret|Token|Authorization)>)/gi,
      "$1[REDACTED]$3"
    );
    for (const secret of envSecrets) {
      out = out.split(secret).join("[REDACTED]");
    }
    return out;
  };

  if (typeof input === "string") return redactStr(input);
  if (input && typeof input === "object") {
    try {
      return JSON.parse(redactStr(JSON.stringify(input)));
    } catch {
      return "[UNSERIALIZABLE_REDACTED]";
    }
  }
  return input;
};

export const toSafeClientError = (err) => {
  if (err instanceof SkyNetError) {
    return {
      code: err.code,
      message: redactSensitiveData(err.message),
      retryable: err.retryable,
      uncertainOutcome: err.uncertainOutcome,
      soapFault: err.soapFault,
      correlationId: err.correlationId,
      details: redactSensitiveData(err.details),
    };
  }
  return {
    code: "SKYNET_INTERNAL_ERROR",
    message: redactSensitiveData(err?.message || "Unexpected shipping error"),
    retryable: false,
    uncertainOutcome: false,
    soapFault: false,
    correlationId: "",
  };
};

