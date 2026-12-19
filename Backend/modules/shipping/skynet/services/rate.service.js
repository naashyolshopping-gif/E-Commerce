import {
  VERIFIED_FFDX_OPERATIONS,
  getSkyNetRuntimeConfig,
} from "../client/endpoint.config.js";
import { invokeFfdxSoapOperation, generateCorrelationId } from "../client/soap.client.js";
import { buildDownloadPriceXmlStream } from "../builders/tracking.builder.js";
import { parseRateResponse } from "../parsers/response.parser.js";
import { resolveIsoCountryCode, resolveCountryNameFromIso } from "../utils/validation.js";
import { SkyNetValidationError, SkyNetError } from "../utils/error.handler.js";
import { withSafeRetry } from "../utils/retry.js";

/**
 * Retrieves real international shipping rates from SkyNet FFDX v12
 * (FileType=5, Action=getprice, Weight in grams via service_ffdx.asmx/WSDataTransfer).
 * NEVER returns hardcoded prices, fabricated delivery estimates, or PostShipping fallbacks.
 */
export const fetchInternationalRates = async ({
  originCountryCode,
  originCountry,
  originCity = "",
  fromType = "",
  fromName = "",
  destinationCountryCode,
  destinationCountry,
  destinationCity = "",
  destinationType = "",
  destinationName = "",
  destinationPostalCode = "",
  weightKg,
  packageCount = 1,
  serviceCode = "",
  currency = "",
  customsValue = null,
}) => {
  const cfg = await getSkyNetRuntimeConfig();
  const originIso = resolveIsoCountryCode(
    originCountryCode || cfg.sender?.countryCode,
    originCountry || cfg.sender?.country
  );
  const destIso = resolveIsoCountryCode(destinationCountryCode, destinationCountry);
  const originCountryFull = String(originCountry || resolveCountryNameFromIso(originIso) || cfg.sender?.country || "").trim();
  const destCountryFull = String(destinationCountry || resolveCountryNameFromIso(destIso) || "").trim();

  const rawFromInput = String(fromName || originCity || "").trim();
  const fromIsIsoCode = /^[A-Za-z]{2}$/.test(rawFromInput) && Boolean(resolveCountryNameFromIso(rawFromInput));
  let resolvedFromType = fromType || "";
  let resolvedFromName = "";
  if (rawFromInput && !fromIsIsoCode) {
    resolvedFromName = rawFromInput;
    resolvedFromType = resolvedFromType || "L";
  } else if (fromIsIsoCode) {
    resolvedFromName = resolveCountryNameFromIso(rawFromInput);
    resolvedFromType = "C";
  } else if (cfg.sender?.city) {
    resolvedFromName = cfg.sender.city;
    resolvedFromType = resolvedFromType || "L";
  } else {
    resolvedFromName = originCountryFull || originIso;
    resolvedFromType = "C";
  }

  const rawDestInput = String(destinationName || destinationCity || "").trim();
  const destIsIsoCode = /^[A-Za-z]{2}$/.test(rawDestInput) && Boolean(resolveCountryNameFromIso(rawDestInput));
  let resolvedDestType = destinationType || "";
  let resolvedDestName = "";
  if (rawDestInput && !destIsIsoCode) {
    resolvedDestName = rawDestInput;
    resolvedDestType = resolvedDestType || "L";
  } else if (destIsIsoCode) {
    resolvedDestName = resolveCountryNameFromIso(rawDestInput);
    resolvedDestType = "C";
  } else {
    resolvedDestName = destCountryFull || destIso;
    resolvedDestType = "C";
  }

  const missing = [];
  if (!resolvedFromName) missing.push("originCity or originCountryCode");
  if (!resolvedDestName) missing.push("destinationCity or destinationCountryCode");
  if (!Number.isFinite(Number(weightKg)) || Number(weightKg) <= 0) missing.push("weightKg (> 0)");
  if (!Number.isFinite(Number(packageCount)) || Number(packageCount) < 1) missing.push("packageCount (>= 1)");

  if (missing.length > 0) {
    throw new SkyNetValidationError(
      `Invalid international rate request. Missing/invalid: ${missing.join(", ")}`,
      missing
    );
  }

  if (
    destIso &&
    Array.isArray(cfg.supportedDestinationCountries) &&
    cfg.supportedDestinationCountries.length > 0 &&
    !cfg.supportedDestinationCountries.includes(destIso)
  ) {
    throw new SkyNetValidationError(
      `Destination country "${destIso}" is currently unsupported for international shipping.`,
      [`unsupported destination: ${destIso}`]
    );
  }

  const correlationId = generateCorrelationId("RATE");
  const resolvedCurrency = String(currency || cfg.defaultCurrency || "AED").toUpperCase();
  const resolvedService = String(serviceCode || cfg.defaultServiceCode || "EN").trim();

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

  const querySkyNetPrice = async (destTypeToUse, destNameToUse) => {
    const xmlStream = buildDownloadPriceXmlStream({
      fromType: resolvedFromType,
      fromName: resolvedFromName,
      destinationType: destTypeToUse,
      destinationName: destNameToUse,
      weightKg: Number(weightKg),
      serviceCode: resolvedService,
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
      serviceCode: resolvedService,
      correlationId,
    });
  };

  let parsed = await querySkyNetPrice(resolvedDestType, resolvedDestName);

  // If a city-level lookup returns no tariff (e.g. small locality not listed in SkyNet's city table),
  // automatically query SkyNet at the Country level ("C") using the full country name.
  if ((!parsed.rates || parsed.rates.length === 0) && resolvedDestType === "L" && destCountryFull) {
    parsed = await querySkyNetPrice("C", destCountryFull);
    if (parsed.rates && parsed.rates.length > 0) {
      resolvedDestType = "C";
      resolvedDestName = destCountryFull;
    }
  }

  if (!parsed.rates || parsed.rates.length === 0) {
    throw new SkyNetError(
      `SkyNet returned no priced rate for ${resolvedFromName} -> ${resolvedDestName} (${weightKg} kg, service ${resolvedService}).`,
      { code: "SKYNET_NO_SERVICES_AVAILABLE", statusCode: 404, correlationId }
    );
  }

  return {
    provider: "skynet",
    correlationId,
    originCountryCode: originIso,
    originName: resolvedFromName,
    destinationCountryCode: destIso,
    destinationName: resolvedDestName,
    destinationPostalCode,
    weightKg: Number(weightKg),
    packageCount: Number(packageCount),
    rates: parsed.rates,
  };
};
