import { parsePhoneNumberFromString } from "libphonenumber-js";

export const SUPPORTED_INCOTERMS = ["DAP", "DDP", "DDU", "EXW", "FCA", "CPT", "CIP"];

export const UAE_COUNTRY_CODE = "AE";
export const UAE_COUNTRY_NAME = "United Arab Emirates";
export const UAE_ONLY_ERROR_MESSAGE =
  "Delivery is only available within the United Arab Emirates (UAE). International deliveries are not supported.";

export const UAE_EMIRATES_MAP = {
  dubai: "Dubai",
  dxb: "Dubai",
  "abu dhabi": "Abu Dhabi",
  abudhabi: "Abu Dhabi",
  auh: "Abu Dhabi",
  sharjah: "Sharjah",
  shj: "Sharjah",
  ajman: "Ajman",
  "ras al khaimah": "Ras Al Khaimah",
  "ras al-khaimah": "Ras Al Khaimah",
  "ras al khaimah (rak)": "Ras Al Khaimah",
  rak: "Ras Al Khaimah",
  fujairah: "Fujairah",
  "al fujairah": "Fujairah",
  "umm al quwain": "Umm Al Quwain",
  "umm al-quwain": "Umm Al Quwain",
  uaq: "Umm Al Quwain",
  "al ain": "Al Ain",
  alain: "Al Ain",
  "al dhafra": "Abu Dhabi",
  "al dhafra (western region)": "Abu Dhabi",
};

export const normalizeUaeEmirate = (raw) => {
  const clean = String(raw || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!clean) return "";
  if (UAE_EMIRATES_MAP[clean]) return UAE_EMIRATES_MAP[clean];
  for (const [key, canonical] of Object.entries(UAE_EMIRATES_MAP)) {
    if (clean.includes(key)) return canonical;
  }
  return "";
};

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

export const isUaeCountry = (countryCode, countryName) => {
  const iso = resolveIsoCountryCode(countryCode, countryName);
  return iso === UAE_COUNTRY_CODE;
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
 * Validates mandatory UAE domestic shipment fields (both outbound and return pickup).
 * Strictly rejects any international origin or destination outside the United Arab Emirates (AE).
 * Does NOT require international customs HS codes / Incoterms for UAE domestic shipments.
 * Returns { valid: boolean, isInternational: false, senderIso, receiverIso, missingFields: string[], warnings: string[] }.
 */
export const validateDomesticUaeShipmentData = ({
  sender = {},
  receiver = {},
  packages = [],
}) => {
  const missingFields = [];
  const warnings = [];

  // Sender checks
  if (!String(sender.companyName || sender.contactName || "").trim()) {
    missingFields.push("sender.contactName");
  }
  if (!String(sender.addressLine1 || "").trim()) missingFields.push("sender.addressLine1");
  if (!String(sender.city || "").trim()) missingFields.push("sender.city");
  const senderIso = resolveIsoCountryCode(sender.countryCode, sender.country) || UAE_COUNTRY_CODE;
  if (senderIso !== UAE_COUNTRY_CODE) {
    missingFields.push(`sender.countryCode must be AE (UAE). ${UAE_ONLY_ERROR_MESSAGE}`);
  }
  const senderPhone = normalizeInternationalPhone(sender.phone, UAE_COUNTRY_CODE);
  if (!senderPhone.valid) missingFields.push("sender.phone (valid UAE phone number required)");

  // Receiver checks
  if (!String(receiver.contactName || receiver.companyName || "").trim()) {
    missingFields.push("receiver.contactName");
  }
  if (!String(receiver.addressLine1 || "").trim()) missingFields.push("receiver.addressLine1");
  if (!String(receiver.city || "").trim()) missingFields.push("receiver.city");
  const receiverIso = resolveIsoCountryCode(receiver.countryCode, receiver.country);
  if (!receiverIso) {
    missingFields.push("receiver.countryCode (AE — United Arab Emirates required)");
  } else if (receiverIso !== UAE_COUNTRY_CODE) {
    missingFields.push(`destination "${receiverIso}" is outside UAE. ${UAE_ONLY_ERROR_MESSAGE}`);
  }
  const receiverPhone = normalizeInternationalPhone(receiver.phone, UAE_COUNTRY_CODE);
  if (!receiverPhone.valid) missingFields.push("receiver.phone (valid UAE phone number required)");

  // Package weight checks (dimensions are optional for UAE domestic courier parcels)
  if (!Array.isArray(packages) || packages.length === 0) {
    missingFields.push("packages (at least one parcel required)");
  } else {
    packages.forEach((pkg, idx) => {
      if (!Number.isFinite(Number(pkg.weightKg)) || Number(pkg.weightKg) <= 0) {
        missingFields.push(`packages[${idx}].weightKg`);
      }
    });
  }

  return {
    valid: missingFields.length === 0,
    isInternational: false,
    senderIso,
    receiverIso: receiverIso || "",
    missingFields,
    warnings,
  };
};

// Backward-compatible alias so existing imports continue working seamlessly
export const validateInternationalShipmentData = validateDomesticUaeShipmentData;

