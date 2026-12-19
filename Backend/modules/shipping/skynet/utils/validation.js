import { parsePhoneNumberFromString } from "libphonenumber-js";

export const SUPPORTED_INCOTERMS = ["DAP", "DDP", "DDU", "EXW", "FCA", "CPT", "CIP"];

// Common ISO-3166-1 alpha-2 country mapping (used ONLY when country name is explicitly present on the order/address)
export const COUNTRY_NAME_TO_ISO = {
  "united arab emirates": "AE",
  uae: "AE",
  "saudi arabia": "SA",
  ksa: "SA",
  kuwait: "KW",
  qatar: "QA",
  bahrain: "BH",
  oman: "OM",
  india: "IN",
  "united kingdom": "GB",
  uk: "GB",
  "united states": "US",
  usa: "US",
  canada: "CA",
  australia: "AU",
  germany: "DE",
  france: "FR",
  italy: "IT",
  spain: "ES",
  netherlands: "NL",
  singapore: "SG",
  malaysia: "MY",
  pakistan: "PK",
  egypt: "EG",
  jordan: "JO",
  lebanon: "LB",
  turkey: "TR",
  china: "CN",
  japan: "JP",
  "south korea": "KR",
  "south africa": "ZA",
  nigeria: "NG",
  kenya: "KE",
  philippines: "PH",
  indonesia: "ID",
  thailand: "TH",
  "new zealand": "NZ",
  ireland: "IE",
  switzerland: "CH",
  sweden: "SE",
  norway: "NO",
  denmark: "DK",
  belgium: "BE",
  austria: "AT",
  poland: "PL",
  portugal: "PT",
  greece: "GR",
  "sri lanka": "LK",
  bangladesh: "BD",
  nepal: "NP",
  brazil: "BR",
  mexico: "MX",
};

export const resolveIsoCountryCode = (countryCode, countryName) => {
  const code = String(countryCode || "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(code)) return code;
  const nameKey = String(countryName || "").trim().toLowerCase();
  if (nameKey && COUNTRY_NAME_TO_ISO[nameKey]) {
    return COUNTRY_NAME_TO_ISO[nameKey];
  }
  return "";
};

const ISO_TO_CANONICAL_COUNTRY = {
  AE: "United Arab Emirates",
  SA: "Saudi Arabia",
  KW: "Kuwait",
  QA: "Qatar",
  BH: "Bahrain",
  OM: "Oman",
  IN: "India",
  GB: "United Kingdom",
  US: "United States",
  CA: "Canada",
  AU: "Australia",
  DE: "Germany",
  FR: "France",
  IT: "Italy",
  ES: "Spain",
  NL: "Netherlands",
  SG: "Singapore",
  MY: "Malaysia",
  PK: "Pakistan",
  EG: "Egypt",
  JO: "Jordan",
  LB: "Lebanon",
  TR: "Turkey",
  CN: "China",
  JP: "Japan",
  KR: "South Korea",
  ZA: "South Africa",
  NG: "Nigeria",
  KE: "Kenya",
  PH: "Philippines",
  ID: "Indonesia",
  TH: "Thailand",
  NZ: "New Zealand",
  IE: "Ireland",
  CH: "Switzerland",
  SE: "Sweden",
  NO: "Norway",
  DK: "Denmark",
  BE: "Belgium",
  AT: "Austria",
  PL: "Poland",
  PT: "Portugal",
  GR: "Greece",
  LK: "Sri Lanka",
  BD: "Bangladesh",
  NP: "Nepal",
  BR: "Brazil",
  MX: "Mexico",
};

export const resolveCountryNameFromIso = (isoCode) => {
  const clean = String(isoCode || "").trim().toUpperCase();
  return ISO_TO_CANONICAL_COUNTRY[clean] || "";
};

export const normalizeInternationalPhone = (rawPhone, defaultCountryCode = undefined) => {
  const cleaned = String(rawPhone || "").trim();
  if (!cleaned) return { valid: false, e164: "", raw: "" };
  try {
    const parsed = parsePhoneNumberFromString(
      cleaned,
      defaultCountryCode && /^[A-Z]{2}$/.test(defaultCountryCode) ? defaultCountryCode : undefined
    );
    if (parsed && parsed.isValid()) {
      return { valid: true, e164: parsed.number, raw: cleaned };
    }
  } catch (_) {}
  // Fallback international check (+ followed by 8-15 digits)
  const digits = cleaned.replace(/[^\d+]/g, "");
  if (/^\+\d{8,15}$/.test(digits)) {
    return { valid: true, e164: digits, raw: cleaned };
  }
  return { valid: false, e164: "", raw: cleaned };
};

export const convertWeightToKg = (weight, unit = "kg") => {
  const num = Number(weight);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const u = String(unit || "kg").toLowerCase();
  if (u === "g") return Number((num / 1000).toFixed(4));
  if (u === "lb") return Number((num * 0.45359237).toFixed(4));
  if (u === "oz") return Number((num * 0.02834952).toFixed(4));
  return Number(num.toFixed(4));
};

export const convertDimensionToCm = (value, unit = "cm") => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  const u = String(unit || "cm").toLowerCase();
  if (u === "mm") return Number((num / 10).toFixed(2));
  if (u === "m") return Number((num * 100).toFixed(2));
  if (u === "in") return Number((num * 2.54).toFixed(2));
  return Number(num.toFixed(2));
};

export const isValidHsCode = (code) => {
  const clean = String(code || "").replace(/[\s.-]/g, "");
  return /^\d{6,10}$/.test(clean);
};

/**
 * Validates all mandatory international shipment and customs fields.
 * NEVER fabricates HS codes, country of origin, weights, dimensions, or addresses.
 * Returns { valid: boolean, missingFields: string[], warnings: string[] }.
 */
export const validateInternationalShipmentData = ({
  sender = {},
  receiver = {},
  packages = [],
  customs = {},
  supportedCountries = [],
}) => {
  const missingFields = [];
  const warnings = [];

  // Sender checks
  if (!String(sender.companyName || sender.contactName || "").trim()) {
    missingFields.push("sender.companyName");
  }
  if (!String(sender.addressLine1 || "").trim()) missingFields.push("sender.addressLine1");
  if (!String(sender.city || "").trim()) missingFields.push("sender.city");
  const senderIso = resolveIsoCountryCode(sender.countryCode, sender.country);
  if (!senderIso) missingFields.push("sender.countryCode");
  const senderPhone = normalizeInternationalPhone(sender.phone, senderIso || undefined);
  if (!senderPhone.valid) missingFields.push("sender.phone (valid international format)");

  // Receiver checks
  if (!String(receiver.contactName || "").trim()) missingFields.push("receiver.contactName");
  if (!String(receiver.addressLine1 || "").trim()) missingFields.push("receiver.addressLine1");
  if (!String(receiver.city || "").trim()) missingFields.push("receiver.city");
  if (!String(receiver.postalCode || "").trim()) missingFields.push("receiver.postalCode");
  const receiverIso = resolveIsoCountryCode(receiver.countryCode, receiver.country);
  if (!receiverIso) missingFields.push("receiver.countryCode (ISO-2 destination country required)");
  const receiverPhone = normalizeInternationalPhone(receiver.phone, receiverIso || undefined);
  if (!receiverPhone.valid) missingFields.push("receiver.phone (valid international phone required)");

  if (
    receiverIso &&
    Array.isArray(supportedCountries) &&
    supportedCountries.length > 0 &&
    !supportedCountries.includes(receiverIso)
  ) {
    missingFields.push(`destination country "${receiverIso}" is not enabled in supported destinations`);
  }

  // Package weight & dimensions checks
  if (!Array.isArray(packages) || packages.length === 0) {
    missingFields.push("packages (at least one parcel required)");
  } else {
    packages.forEach((pkg, idx) => {
      if (!Number.isFinite(Number(pkg.weightKg)) || Number(pkg.weightKg) <= 0) {
        missingFields.push(`packages[${idx}].weightKg`);
      }
      if (!Number.isFinite(Number(pkg.lengthCm)) || Number(pkg.lengthCm) <= 0) {
        missingFields.push(`packages[${idx}].lengthCm`);
      }
      if (!Number.isFinite(Number(pkg.widthCm)) || Number(pkg.widthCm) <= 0) {
        missingFields.push(`packages[${idx}].widthCm`);
      }
      if (!Number.isFinite(Number(pkg.heightCm)) || Number(pkg.heightCm) <= 0) {
        missingFields.push(`packages[${idx}].heightCm`);
      }
    });
  }

  // International customs checks (when cross-border or explicitly international)
  const isInternational = !senderIso || !receiverIso || senderIso !== receiverIso;
  if (isInternational) {
    const incoterms = String(customs.incoterms || "").trim().toUpperCase();
    if (!SUPPORTED_INCOTERMS.includes(incoterms)) {
      missingFields.push(`customs.incoterms (must be one of ${SUPPORTED_INCOTERMS.join(", ")})`);
    }
    if (!String(customs.currency || "").trim() || !/^[A-Z]{3}$/.test(String(customs.currency).trim().toUpperCase())) {
      missingFields.push("customs.currency (3-letter ISO currency)");
    }
    if (!Number.isFinite(Number(customs.declaredValue)) || Number(customs.declaredValue) <= 0) {
      missingFields.push("customs.declaredValue");
    }
    if (!String(customs.commercialInvoiceNumber || "").trim()) {
      missingFields.push("customs.commercialInvoiceNumber");
    }
    if (!String(customs.declarationStatement || "").trim()) {
      missingFields.push("customs.declarationStatement");
    }

    const items = Array.isArray(customs.items) ? customs.items : [];
    if (items.length === 0) {
      missingFields.push("customs.items (at least one line item required)");
    } else {
      items.forEach((item, idx) => {
        const label = item.sku || `item #${idx + 1}`;
        if (!String(item.description || "").trim()) {
          missingFields.push(`customs.items[${idx}].description (${label})`);
        }
        if (!Number.isFinite(Number(item.quantity)) || Number(item.quantity) < 1) {
          missingFields.push(`customs.items[${idx}].quantity (${label})`);
        }
        if (!Number.isFinite(Number(item.unitValue)) || Number(item.unitValue) <= 0) {
          missingFields.push(`customs.items[${idx}].unitValue (${label})`);
        }
        // Strictly require explicit HS code — NEVER auto-fabricate generic HS codes
        if (!isValidHsCode(item.hsCode)) {
          missingFields.push(`customs.items[${idx}].hsCode (6-10 digit HS code required for ${label})`);
        }
        if (!resolveIsoCountryCode(item.countryOfOrigin, item.countryOfOrigin)) {
          missingFields.push(`customs.items[${idx}].countryOfOrigin (ISO-2 country required for ${label})`);
        }
      });
    }
  } else {
    warnings.push("Domestic shipment detected (origin and destination country codes match).");
  }

  return {
    valid: missingFields.length === 0,
    isInternational,
    senderIso,
    receiverIso,
    missingFields,
    warnings,
  };
};

