import mongoose from "mongoose";
import Setting from "../../../../models/Setting.js";

/**
 * Verified WSDL Metadata from live FFDX web services:
 *   Namespace: http://www.ffdx.net/
 *   Customer Service (service_customer.asmx):
 *     - UploadBooking
 *     - UploadCMawbWithLabelToServer
 *     - FinaliseShipment
 *     - GetShipmentNobyReferences
 *   FFDX Main Service (service_ffdx.asmx):
 *     - WSDataTransfer
 *     - WSDownloadWeightJob / WSUpdateWeightJob
 *     - WSDownloadPrintJob / WSUpdatePrintJob
 *
 * CRITICAL: API version and endpoint URLs are NEVER hardcoded to v11 —
 * they must come from SKYNET_API_VERSION / SKYNET_CUSTOMER_SERVICE_URL / SKYNET_FFDX_SERVICE_URL
 * (or admin SkyNet Settings in MongoDB).
 */
export const FFDX_SOAP_NAMESPACE = "http://www.ffdx.net/";

export const VERIFIED_CUSTOMER_OPERATIONS = {
  UPLOAD_BOOKING: {
    operation: "UploadBooking",
    soapAction: `${FFDX_SOAP_NAMESPACE}UploadBooking`,
    service: "customer",
  },
  UPLOAD_CMAWB_WITH_LABEL: {
    operation: "UploadCMawbWithLabelToServer",
    soapAction: `${FFDX_SOAP_NAMESPACE}UploadCMawbWithLabelToServer`,
    service: "customer",
  },
  FINALISE_SHIPMENT: {
    operation: "FinaliseShipment",
    soapAction: `${FFDX_SOAP_NAMESPACE}FinaliseShipment`,
    service: "customer",
  },
  GET_SHIPMENT_NO_BY_REFERENCES: {
    operation: "GetShipmentNobyReferences",
    soapAction: `${FFDX_SOAP_NAMESPACE}GetShipmentNobyReferences`,
    service: "customer",
  },
};

export const VERIFIED_FFDX_OPERATIONS = {
  WS_DATA_TRANSFER: {
    operation: "WSDataTransfer",
    soapAction: `${FFDX_SOAP_NAMESPACE}WSDataTransfer`,
    service: "ffdx",
  },
};

export const SKYNET_SETTINGS_KEY = "skynet_shipping_config";

/**
 * Official SkyNet FFDX Appendix A1 — File Types.
 */
export const SKYNET_FILE_TYPES = Object.freeze({
  DOWNLOAD_TRACKING: 2,
  JOB_COLLECTION_UPLOAD: 4,
  DOWNLOAD_PRICING: 5,
  OFFICE_LOCATOR: 9,
  UPDATE_ALTERNATE_REFERENCE: 12,
  SHIPMENT_UPLOAD: 19,
});

export const UAE_COUNTRY_CODE = "AE";
export const UAE_COUNTRY_NAME = "United Arab Emirates";

export const UAE_EMIRATES = Object.freeze([
  "Dubai",
  "Abu Dhabi",
  "Sharjah",
  "Ajman",
  "Ras Al Khaimah",
  "Fujairah",
  "Umm Al Quwain",
  "Al Ain",
]);

/**
 * UAE Domestic & Return SkyNet FFDX Service Type Codes (active selectable services).
 */
export const UAE_DOMESTIC_SERVICE_TYPE_CODES = [
  { code: "EDO", name: "Domestic Express", category: "UAE Domestic" },
  { code: "EDOB", name: "Domestic Express Bullet Service 4 to 6 Hrs.", category: "UAE Domestic" },
  { code: "EDOSAME612", name: "Domestic Express Same Day Service 6 to 12 Hrs", category: "UAE Domestic" },
  { code: "EDOC", name: "Domestic Routed Collection", category: "UAE Domestic" },
  { code: "EDOR", name: "Domestic Express Return Services", category: "UAE Returns" },
  { code: "RTO", name: "Return to Origin", category: "UAE Returns" },
  { code: "RTTS", name: "Return Transportation Services", category: "UAE Returns" },
];

export const UAE_DOMESTIC_SERVICE_CODE_SET = new Set(
  UAE_DOMESTIC_SERVICE_TYPE_CODES.map((s) => s.code)
);

/**
 * Official SkyNet FFDX Appendix A7 — Full Service Type Code lookup map (kept for historical display).
 */
export const SKYNET_SERVICE_TYPE_CODES = [
  { code: "EN", name: "Export Express Non Doc", category: "Export" },
  { code: "ED", name: "Export Express DOC", category: "Export" },
  { code: "EC", name: "Export Economy", category: "Export" },
  { code: "CATA", name: "Export Cargo Airport to Airport", category: "Export" },
  { code: "ECDTA", name: "Export Courier Door to Airport", category: "Export" },
  { code: "EPC", name: "Export Personal Cargo", category: "Export" },
  { code: "ROAD", name: "Export Road Transport", category: "Export" },
  { code: "ERTF", name: "Export Road Transport - FTL", category: "Export" },
  { code: "ERTL", name: "Export Road Transport - LTL", category: "Export" },
  { code: "SEA", name: "Export Sea", category: "Export" },
  { code: "EDO", name: "Domestic Express", category: "Domestic" },
  { code: "EDOB", name: "Domestic Express Bullet Service 4 to 6 Hrs.", category: "Domestic" },
  { code: "EDOR", name: "Domestic Express Return Services", category: "Domestic" },
  { code: "EDOSAME612", name: "Domestic Express Same Day Service 6 to 12 Hrs", category: "Domestic" },
  { code: "EDOC", name: "Domestic Routed Collection", category: "Domestic" },
  { code: "CD", name: "Clearance and delivery", category: "Import & Clearance" },
  { code: "IC", name: "Import Cargo", category: "Import & Clearance" },
  { code: "IED", name: "Import Express DOC", category: "Import & Clearance" },
  { code: "IEND", name: "Import Express Non DOC", category: "Import & Clearance" },
  { code: "IR", name: "Import Road Transport", category: "Import & Clearance" },
  { code: "IRTF", name: "Import Road Transport - FTL", category: "Import & Clearance" },
  { code: "IRTL", name: "Import Road Transport - LTL", category: "Import & Clearance" },
  { code: "IS", name: "Import Sea", category: "Import & Clearance" },
  { code: "TC", name: "Transit And Cross Countries Cargo", category: "Transit & Special" },
  { code: "TE", name: "Transit And Cross Countries Express", category: "Transit & Special" },
  { code: "OBC", name: "On Board Courier", category: "Transit & Special" },
  { code: "RTO", name: "Return to Origin", category: "Returns" },
  { code: "RTTS", name: "Return Transportation Services", category: "Returns" },
  { code: "TEMP", name: "Temperature Controlled Shipment", category: "Transit & Special" },
  { code: "TBLNEXT", name: "Thabit Logistics Next Day", category: "Partner" },
  { code: "TBLRVS", name: "Thabit Logistics Reverse Shipment", category: "Partner" },
];

export const SKYNET_SERVICE_TYPE_MAP = Object.freeze(
  Object.fromEntries(SKYNET_SERVICE_TYPE_CODES.map((s) => [s.code, s.name]))
);

export const getServiceTypeName = (code) => {
  const key = String(code || "").trim().toUpperCase();
  return key ? SKYNET_SERVICE_TYPE_MAP[key] || "" : "";
};

export const isKnownServiceTypeCode = (code) => {
  const key = String(code || "").trim().toUpperCase();
  return Boolean(key && SKYNET_SERVICE_TYPE_MAP[key]);
};

export const DEFAULT_DB_SETTINGS = {
  enabled: false,
  autoBookingEnabled: false,
  environment: "sandbox",
  apiVersion: "",
  customerServiceUrl: "",
  ffdxServiceUrl: "",
  defaultServiceCode: "EDO",
  defaultReturnServiceCode: "EDOR",
  defaultIncoterms: "DAP",
  defaultCurrency: "AED",
  levelConfirm: "Summary",
  xmlSchemaVerified: false,
  trackingPollIntervalMinutes: 30,
  supportedDestinationCountries: [UAE_COUNTRY_CODE],
  sender: {
    companyName: "NASHIA FOR READY MADE CLOTHES TRADING LLC",
    contactName: "Ashna Ashkar",
    phone: "+971581199632",
    email: "naashyolshopping@gmail.com",
    addressLine1: "Shop number- 5 & 6 Al Sharq Building, Al Qulaiaah",
    addressLine2: "Al Sharjah, UAE",
    city: "Sharjah",
    state: "Sharjah",
    postalCode: "00000",
    country: UAE_COUNTRY_NAME,
    countryCode: UAE_COUNTRY_CODE,
  },
};

let cachedDbSettings = null;
let cachedAt = 0;

export const invalidateSkyNetConfigCache = () => {
  cachedDbSettings = null;
  cachedAt = 0;
};

export const loadSkyNetDbSettings = async (forceRefresh = false) => {
  if (!forceRefresh && cachedDbSettings && Date.now() - cachedAt < 10000) {
    return cachedDbSettings;
  }
  if (mongoose.connection.readyState !== 1) {
    return { ...DEFAULT_DB_SETTINGS };
  }
  try {
    const doc = await Setting.findOne({ key: SKYNET_SETTINGS_KEY }).lean();
    const val = doc?.value && typeof doc.value === "object" ? doc.value : {};
    cachedDbSettings = {
      ...DEFAULT_DB_SETTINGS,
      ...val,
      _hasDoc: Boolean(doc),
      sender: { ...DEFAULT_DB_SETTINGS.sender, ...(val.sender || {}) },
    };
    cachedAt = Date.now();
    return cachedDbSettings;
  } catch {
    return { ...DEFAULT_DB_SETTINGS };
  }
};

/**
 * Resolves full runtime SkyNet configuration (backend-only env vars + non-secret admin settings).
 * Secrets (Password, EntityPIN, API Key) ONLY come from process.env and are NEVER persisted to Setting or returned to clients.
 */
export const getSkyNetRuntimeConfig = async (forceRefresh = false) => {
  const db = await loadSkyNetDbSettings(forceRefresh);

  const envEnabled = String(process.env.SKYNET_ENABLED || "").toLowerCase() === "true";
  const envAutoBook = String(process.env.SKYNET_AUTO_BOOKING_ENABLED || "").toLowerCase() === "true";
  // Respect explicit Admin Settings environment when saved in MongoDB; fall back to SKYNET_ENVIRONMENT env var
  const dbHasExplicitEnv = db._hasDoc && (db.environment === "production" || db.environment === "sandbox");
  const environment =
    (dbHasExplicitEnv ? db.environment : (process.env.SKYNET_ENVIRONMENT || db.environment || "sandbox")).toLowerCase() === "production"
      ? "production"
      : "sandbox";

  const apiVersion = String(process.env.SKYNET_API_VERSION || db.apiVersion || "").trim();
  const baseHost = String(process.env.SKYNET_WS_BASE_URL || "https://ws05.ffdx.net/ffdx_ws").replace(/\/+$/, "");

  const customerServiceUrl = String(
    process.env.SKYNET_CUSTOMER_SERVICE_URL ||
      db.customerServiceUrl ||
      (apiVersion ? `${baseHost}/${apiVersion}/service_customer.asmx` : "")
  ).trim();

  const ffdxServiceUrl = String(
    process.env.SKYNET_FFDX_SERVICE_URL ||
      db.ffdxServiceUrl ||
      (apiVersion ? `${baseHost}/${apiVersion}/service_ffdx.asmx` : "")
  ).trim();

  const xmlSchemaVerified =
    String(process.env.SKYNET_XML_SCHEMA_VERIFIED || "").toLowerCase() === "true" ||
    Boolean(db.xmlSchemaVerified);

  const isSandbox = environment === "sandbox";
  const username = String(
    (isSandbox && process.env.SKYNET_SANDBOX_USERNAME) || process.env.SKYNET_DEVELOPER_USERNAME || ""
  ).trim();
  const password = String(
    (isSandbox && process.env.SKYNET_SANDBOX_PASSWORD) || process.env.SKYNET_DEVELOPER_PASSWORD || ""
  ).trim();
  const entityId = String(
    (isSandbox && process.env.SKYNET_SANDBOX_ENTITY_ID) || process.env.SKYNET_ENTITY_ID || ""
  ).trim();
  const entityPin = String(
    (isSandbox && process.env.SKYNET_SANDBOX_ENTITY_PIN) || process.env.SKYNET_ENTITY_PIN || ""
  ).trim();

  const rawDefaultService = String(process.env.SKYNET_DEFAULT_SERVICE_CODE || db.defaultServiceCode || "EDO")
    .trim()
    .toUpperCase();
  // Platform is UAE domestic-only: coerce legacy international export default ("EN"/"ED"/"EC") to "EDO"
  const resolvedDefaultService = UAE_DOMESTIC_SERVICE_CODE_SET.has(rawDefaultService)
    ? rawDefaultService
    : "EDO";

  const rawReturnService = String(process.env.SKYNET_RETURN_SERVICE_CODE || db.defaultReturnServiceCode || "EDOR")
    .trim()
    .toUpperCase();
  const resolvedReturnService = UAE_DOMESTIC_SERVICE_CODE_SET.has(rawReturnService)
    ? rawReturnService
    : "EDOR";

  const mergedSender = {
    ...DEFAULT_DB_SETTINGS.sender,
    ...(db.sender || {}),
    country: UAE_COUNTRY_NAME,
    countryCode: UAE_COUNTRY_CODE,
  };

  return {
    enabled: envEnabled || Boolean(db.enabled),
    autoBookingEnabled: envAutoBook || Boolean(db.autoBookingEnabled),
    environment,
    apiVersion,
    customerServiceUrl,
    ffdxServiceUrl,
    username,
    password,
    entityId,
    entityPin,
    accountNumber: String(process.env.SKYNET_ACCOUNT_NUMBER || "").trim(),
    apiKey: String(process.env.SKYNET_API_KEY || "").trim(),
    levelConfirm: String(process.env.SKYNET_LEVEL_CONFIRM || db.levelConfirm || "Summary").trim(),
    defaultServiceCode: resolvedDefaultService,
    defaultReturnServiceCode: resolvedReturnService,
    defaultIncoterms: String(db.defaultIncoterms || "DAP").trim().toUpperCase(),
    defaultCurrency: String(db.defaultCurrency || "AED").trim().toUpperCase(),
    timeoutMs: Math.max(3000, Number(process.env.SKYNET_TIMEOUT_MS || 45000)),
    trackingPollIntervalMinutes: Math.max(5, Number(db.trackingPollIntervalMinutes || 30)),
    // Strictly UAE domestic-only delivery
    supportedDestinationCountries: [UAE_COUNTRY_CODE],
    domesticOnly: true,
    sender: mergedSender,
    xmlSchemaVerified,
  };
};

/**
 * Validates SkyNet configuration without leaking any credentials.
 */
export const validateSkyNetConfig = (cfg) => {
  const missing = [];
  const warnings = [];

  if (!cfg.apiVersion && !cfg.customerServiceUrl) {
    missing.push("SKYNET_API_VERSION or SKYNET_CUSTOMER_SERVICE_URL (account-specific FFDX version)");
  }
  if (!cfg.customerServiceUrl) {
    missing.push("SKYNET_CUSTOMER_SERVICE_URL");
  }
  if (!cfg.ffdxServiceUrl) {
    missing.push("SKYNET_FFDX_SERVICE_URL");
  }
  if (!cfg.username) {
    missing.push("SKYNET_DEVELOPER_USERNAME (required by FFDX SOAP operations)");
  }
  if (!cfg.password) {
    missing.push("SKYNET_DEVELOPER_PASSWORD (required by FFDX SOAP operations)");
  }
  if (!cfg.entityId) {
    missing.push("SKYNET_ENTITY_ID (required by FFDX xmlStream/Entity auth)");
  }
  if (!cfg.entityPin) {
    missing.push("SKYNET_ENTITY_PIN (required by FFDX xmlStream/Entity auth)");
  }
  if (!cfg.accountNumber) {
    missing.push("SKYNET_ACCOUNT_NUMBER");
  }
  if (!cfg.xmlSchemaVerified) {
    warnings.push(
      "GETOnline Developer Docs (ws01.ffdx.net/v8/developers_docs_wsc.aspx) are login-gated. Verify account-specific inner xmlStream schemas & service codes, then set SKYNET_XML_SCHEMA_VERIFIED=true before live booking."
    );
  }
  if (cfg.environment === "production" && !cfg.enabled) {
    warnings.push("Environment is set to production while SKYNET_ENABLED is false (safe mode).");
  }

  return {
    isConfigured: missing.length === 0,
    isReadyForLiveCalls: Boolean(cfg.enabled && missing.length === 0 && cfg.xmlSchemaVerified),
    missing,
    warnings,
  };
};

/**
 * Returns a sanitized, browser-safe view of SkyNet configuration (NEVER includes passwords, PINs, or API keys).
 */
export const getSanitizedSkyNetSettings = async () => {
  const cfg = await getSkyNetRuntimeConfig(true);
  const validation = validateSkyNetConfig(cfg);
  return {
    enabled: cfg.enabled,
    autoBookingEnabled: cfg.autoBookingEnabled,
    environment: cfg.environment,
    apiVersion: cfg.apiVersion,
    customerServiceUrl: cfg.customerServiceUrl,
    ffdxServiceUrl: cfg.ffdxServiceUrl,
    accountNumberMasked: cfg.accountNumber
      ? `${cfg.accountNumber.slice(0, 2)}****${cfg.accountNumber.slice(-2)}`
      : "",
    credentialsStatus: {
      hasAccountNumber: Boolean(cfg.accountNumber),
      hasApiKey: Boolean(cfg.apiKey),
      hasDeveloperUsername: Boolean(cfg.username),
      hasDeveloperPassword: Boolean(cfg.password),
      hasEntityId: Boolean(cfg.entityId),
      hasEntityPin: Boolean(cfg.entityPin),
    },
    defaultServiceCode: cfg.defaultServiceCode,
    defaultServiceName: getServiceTypeName(cfg.defaultServiceCode),
    defaultReturnServiceCode: cfg.defaultReturnServiceCode,
    defaultReturnServiceName: getServiceTypeName(cfg.defaultReturnServiceCode),
    serviceTypes: UAE_DOMESTIC_SERVICE_TYPE_CODES,
    uaeEmirates: UAE_EMIRATES,
    domesticOnly: true,
    defaultIncoterms: cfg.defaultIncoterms,
    defaultCurrency: cfg.defaultCurrency,
    levelConfirm: cfg.levelConfirm,
    trackingPollIntervalMinutes: cfg.trackingPollIntervalMinutes,
    supportedDestinationCountries: [UAE_COUNTRY_CODE],
    sender: cfg.sender,
    xmlSchemaVerified: cfg.xmlSchemaVerified,
    readiness: validation,
  };
};

/**
 * Startup configuration check (called once on backend boot). Never crashes startup when disabled;
 * logs clear structured readiness diagnostics with zero secrets.
 */
export const validateSkyNetConfigOnStartup = async () => {
  const cfg = await getSkyNetRuntimeConfig(true);
  const check = validateSkyNetConfig(cfg);
  if (!cfg.enabled) {
    console.log(
      `📦 SkyNet Shipping: disabled (env=${cfg.environment}, account=${cfg.accountNumber ? "configured" : "missing"}, missing FFDX vars=${check.missing.length})`
    );
  } else if (!check.isReadyForLiveCalls) {
    console.warn(
      `⚠️ SkyNet Shipping enabled but NOT ready for live calls. Missing: ${check.missing.join(", ") || "SKYNET_XML_SCHEMA_VERIFIED=true"}`
    );
  } else {
    console.log(`✅ SkyNet Shipping ready (env=${cfg.environment}, version=${cfg.apiVersion || "custom-url"})`);
  }
  return check;
};

