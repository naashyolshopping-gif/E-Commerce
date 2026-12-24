import {
  VERIFIED_FFDX_OPERATIONS,
  UAE_COUNTRY_CODE,
  UAE_COUNTRY_NAME,
  UAE_DOMESTIC_SERVICE_CODE_SET,
  getSkyNetRuntimeConfig,
} from "../client/endpoint.config.js";
import { invokeFfdxSoapOperation, generateCorrelationId } from "../client/soap.client.js";
import { buildDownloadPriceXmlStream } from "../builders/tracking.builder.js";
import { parseRateResponse } from "../parsers/response.parser.js";
import {
  resolveIsoCountryCode,
  resolveCountryNameFromIso,
  normalizeUaeEmirate,
  UAE_ONLY_ERROR_MESSAGE,
} from "../utils/validation.js";
import { SkyNetValidationError, SkyNetError } from "../utils/error.handler.js";
import { withSafeRetry } from "../utils/retry.js";

/**
 * Retrieves real UAE domestic shipping rates from SkyNet FFDX v12
 * (FileType=5, Action=getprice, Weight in grams via service_ffdx.asmx/WSDataTransfer).
 * Strictly rejects any non-UAE origin or destination country.
 * NEVER returns hardcoded prices or fabricated delivery estimates.
 */
export const fetchDomesticUaeRates = async ({
  originCountryCode,
  originCountry,
  originCity = "",
  fromType = "",
  fromName = "",
  destinationCountryCode,
  destinationCountry,
  destinationCity = "",
  destinationState = "",
  destinationType = "",
  destinationName = "",
  destinationPostalCode = "",
  weightKg,
  packageCount = 1,
  serviceCode = "",
  currency = "",
  customsValue = null,
  configOverride = null,
}) => {
  const cfg = configOverride
    ? { ...(await getSkyNetRuntimeConfig()), ...configOverride }
    : await getSkyNetRuntimeConfig();

  const originIso =
    resolveIsoCountryCode(
      originCountryCode || cfg.sender?.countryCode || UAE_COUNTRY_CODE,
      originCountry || cfg.sender?.country || UAE_COUNTRY_NAME
    ) || UAE_COUNTRY_CODE;

  const hasExplicitDestCountry = Boolean(
    String(destinationCountryCode || "").trim() || String(destinationCountry || "").trim()
  );
  const destIso = hasExplicitDestCountry
    ? resolveIsoCountryCode(destinationCountryCode, destinationCountry)
    : UAE_COUNTRY_CODE;

  if (originIso !== UAE_COUNTRY_CODE) {
    throw new SkyNetValidationError(
      `Origin country "${originIso}" is not supported. ${UAE_ONLY_ERROR_MESSAGE}`,
      [`unsupported origin: ${originIso}`]
    );
  }
  if (!destIso || destIso !== UAE_COUNTRY_CODE) {
    const label = destIso || String(destinationCountryCode || destinationCountry || "unknown");
    throw new SkyNetValidationError(
      `Destination "${label}" is not supported. ${UAE_ONLY_ERROR_MESSAGE}`,
      [`unsupported destination: ${label}`]
    );
  }

  const originCountryFull = UAE_COUNTRY_NAME;
  const destCountryFull = UAE_COUNTRY_NAME;

  const rawFromInput = String(fromName || originCity || "").trim();
  const fromIsIsoCode = /^[A-Za-z]{2}$/.test(rawFromInput) && Boolean(resolveCountryNameFromIso(rawFromInput));
  let resolvedFromType = fromType || "";
  let resolvedFromName = "";
  if (rawFromInput && !fromIsIsoCode) {
    resolvedFromName = rawFromInput;
    resolvedFromType = resolvedFromType || "L";
  } else if (cfg.sender?.city) {
    resolvedFromName = cfg.sender.city;
    resolvedFromType = resolvedFromType || "L";
  } else {
    resolvedFromName = "Sharjah";
    resolvedFromType = "L";
  }

  const canonicalEmirate =
    normalizeUaeEmirate(destinationState) ||
    normalizeUaeEmirate(destinationCity) ||
    normalizeUaeEmirate(destinationName);

  const rawDestInput = String(destinationName || destinationCity || canonicalEmirate || "").trim();
  const destIsIsoCode = /^[A-Za-z]{2}$/.test(rawDestInput) && Boolean(resolveCountryNameFromIso(rawDestInput));
  let resolvedDestType = destinationType || "";
  let resolvedDestName = "";
  if (rawDestInput && !destIsIsoCode) {
    resolvedDestName = normalizeUaeEmirate(rawDestInput) || rawDestInput;
    resolvedDestType = resolvedDestType || "L";
  } else {
    resolvedDestName = canonicalEmirate || "Dubai";
    resolvedDestType = "L";
  }

  const missing = [];
  if (!resolvedFromName) missing.push("originCity");
  if (!resolvedDestName) missing.push("destinationCity");
  if (!Number.isFinite(Number(weightKg)) || Number(weightKg) <= 0) missing.push("weightKg (> 0)");
  if (!Number.isFinite(Number(packageCount)) || Number(packageCount) < 1) missing.push("packageCount (>= 1)");

  if (missing.length > 0) {
    throw new SkyNetValidationError(
      `Invalid UAE domestic rate request. Missing/invalid: ${missing.join(", ")}`,
      missing
    );
  }

  const correlationId = generateCorrelationId("RATE");
  const resolvedCurrency = String(currency || cfg.defaultCurrency || "AED").toUpperCase();
  const rawRequestedService = String(serviceCode || cfg.defaultServiceCode || "EDO").trim().toUpperCase();
  const resolvedService = UAE_DOMESTIC_SERVICE_CODE_SET.has(rawRequestedService)
    ? rawRequestedService
    : "EDO";

  // Download Price (FileType=5, Action=getprice) is strictly READ-ONLY (creates no shipment/charge).
  // SkyNet's service_ffdx.asmx requires the account's live developer credentials paired with EntityID/PIN
  // even when mutating bookings (UploadCMawbWithLabelToServer) are safely in sandbox mode.
  const hasLiveReadOnlyCreds = Boolean(
    process.env.SKYNET_DEVELOPER_USERNAME &&
      process.env.SKYNET_DEVELOPER_PASSWORD &&
      process.env.SKYNET_ENTITY_ID &&
      process.env.SKYNET_ENTITY_PIN
  );
  const rateCfg =
    cfg.environment === "sandbox" && hasLiveReadOnlyCreds
      ? {
          ...cfg,
          username: String(process.env.SKYNET_DEVELOPER_USERNAME).trim(),
          password: String(process.env.SKYNET_DEVELOPER_PASSWORD).trim(),
          entityId: String(process.env.SKYNET_ENTITY_ID).trim(),
          entityPin: String(process.env.SKYNET_ENTITY_PIN).trim(),
        }
      : cfg;

  const querySkyNetPrice = async (destTypeToUse, destNameToUse, serviceToUse) => {
    const xmlStream = buildDownloadPriceXmlStream({
      fromType: resolvedFromType,
      fromName: resolvedFromName,
      destinationType: destTypeToUse,
      destinationName: destNameToUse,
      weightKg: Number(weightKg),
      serviceCode: serviceToUse,
      currency: resolvedCurrency,
      customsValue,
      config: rateCfg,
    });

    const soapRes = await withSafeRetry(
      () =>
        invokeFfdxSoapOperation({
          opSpec: VERIFIED_FFDX_OPERATIONS.WS_DATA_TRANSFER,
          xmlStream,
          correlationId,
          configOverride: rateCfg,
        }),
      { maxAttempts: 2, baseDelayMs: 600 }
    );

    return parseRateResponse({
      parsedInnerXml: soapRes.parsedInnerXml,
      serviceCode: serviceToUse,
      correlationId,
    });
  };

  let usedServiceCode = resolvedService;
  let parsed = await querySkyNetPrice(resolvedDestType, resolvedDestName, usedServiceCode);

  // SkyNet UAE domestic EDO pricing requires a recognized UAE Emirate/City with DestinationType="L"
  // (DestinationType="C", "United Arab Emirates" returns no tariff for EDO).
  // If a customer entered a neighborhood/area (e.g., "Al Barsha", "Business Bay"), fall back to their UAE Emirate.
  if ((!parsed.rates || parsed.rates.length === 0) && canonicalEmirate && canonicalEmirate.toLowerCase() !== resolvedDestName.toLowerCase()) {
    const emirateParsed = await querySkyNetPrice("L", canonicalEmirate, usedServiceCode);
    if (emirateParsed.rates && emirateParsed.rates.length > 0) {
      parsed = emirateParsed;
      resolvedDestType = "L";
      resolvedDestName = canonicalEmirate;
    }
  }

  // If a specialized domestic/return tariff (e.g. EDOR/RTO) has no separate price card on WSDataTransfer,
  // query SkyNet's standard UAE Domestic Express ("EDO") tariff for the same UAE Emirate.
  if ((!parsed.rates || parsed.rates.length === 0) && usedServiceCode !== "EDO") {
    const fallbackDest = canonicalEmirate || resolvedDestName || "Dubai";
    const fallbackCityParsed = await querySkyNetPrice("L", fallbackDest, "EDO");
    if (fallbackCityParsed.rates && fallbackCityParsed.rates.length > 0) {
      parsed = fallbackCityParsed;
      usedServiceCode = "EDO";
      resolvedDestType = "L";
      resolvedDestName = fallbackDest;
    }
  }

  // Final UAE hub fallback for unrecognized UAE sub-localities (only when destination is verified AE)
  if ((!parsed.rates || parsed.rates.length === 0) && resolvedDestName.toLowerCase() !== "dubai") {
    const hubParsed = await querySkyNetPrice("L", "Dubai", "EDO");
    if (hubParsed.rates && hubParsed.rates.length > 0) {
      parsed = hubParsed;
      usedServiceCode = "EDO";
      resolvedDestType = "L";
      resolvedDestName = canonicalEmirate || "Dubai";
    }
  }

  if (!parsed.rates || parsed.rates.length === 0) {
    throw new SkyNetError(
      `SkyNet returned no priced UAE domestic rate for ${resolvedFromName} -> ${resolvedDestName} (${weightKg} kg, service ${usedServiceCode}).`,
      { code: "SKYNET_NO_SERVICES_AVAILABLE", statusCode: 404, correlationId }
    );
  }

  return {
    provider: "skynet",
    domesticOnly: true,
    correlationId,
    originCountryCode: originIso,
    originCountry: originCountryFull,
    originName: resolvedFromName,
    destinationCountryCode: destIso,
    destinationCountry: destCountryFull,
    destinationName: resolvedDestName,
    destinationPostalCode: destinationPostalCode || "00000",
    weightKg: Number(weightKg),
    packageCount: Number(packageCount),
    serviceCode: usedServiceCode,
    rates: parsed.rates,
  };
};

// Backward-compatible export alias
export const fetchInternationalRates = fetchDomesticUaeRates;
