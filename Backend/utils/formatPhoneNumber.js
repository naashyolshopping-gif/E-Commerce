import { parsePhoneNumber } from "libphonenumber-js";

/**
 * Normalizes and formats a phone number with country code into strict E.164 (no spaces).
 * Preserves international country codes (e.g. +971..., +1..., +91...).
 * Defaults to +91 (India) if a plain 10-digit number is provided.
 */
export const formatPhoneNumber = (phone, defaultCountryCode = "91") => {
  if (!phone) return null;
  const raw = String(phone).trim();
  const compact = raw.replace(/[\s\-().]/g, "");
  const withPlus = compact.startsWith("+") ? compact : `+${compact}`;

  try {
    const parsed = parsePhoneNumber(withPlus);
    if (parsed && parsed.number) {
      return parsed.number; // E.164 e.g. +918129429517 or +971501234567
    }
  } catch (err) {}

  let digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.substring(1);
  }

  if (digits.length === 10) {
    return `+${defaultCountryCode}${digits}`;
  }

  return digits ? `+${digits}` : raw;
};

/**
 * Builds a MongoDB $or lookup filter that matches any legacy or formatted
 * representation of the same phone number (E.164, digits-only, with spaces/dashes,
 * or 10-digit national number for the same country).
 */
export const buildPhoneLookupQuery = (phone, defaultCountryCode = "91") => {
  const raw = String(phone || "").trim();
  const formattedPhone = formatPhoneNumber(raw, defaultCountryCode);
  const digitsOnly = (formattedPhone || raw).replace(/\D/g, "");

  const candidates = new Set();
  if (formattedPhone) candidates.add(formattedPhone);
  if (digitsOnly) {
    candidates.add(digitsOnly);
    candidates.add(`+${digitsOnly}`);
  }
  if (raw) candidates.add(raw);

  // Extract national number if parsable (or 10-digit local suffix for default country code)
  let nationalDigits = "";
  try {
    const parsed = parsePhoneNumber(formattedPhone || raw);
    if (parsed?.nationalNumber) {
      nationalDigits = String(parsed.nationalNumber);
      candidates.add(nationalDigits);
    }
  } catch {}

  if (!nationalDigits && digitsOnly.length > 10 && digitsOnly.startsWith(defaultCountryCode)) {
    nationalDigits = digitsOnly.slice(defaultCountryCode.length);
    if (nationalDigits.length === 10) {
      candidates.add(nationalDigits);
    }
  }

  const orConditions = Array.from(candidates).map((val) => ({ phone: val }));

  // Regex tolerant to spaces, dashes, or parentheses stored in older records (e.g. "+91 88480 80346")
  if (digitsOnly.length >= 8) {
    const spacedPattern = `^\\+?[\\s\\-()]*${digitsOnly.split("").join("[\\s\\-()]*")}$`;
    orConditions.push({ phone: { $regex: spacedPattern } });
  }

  return {
    formattedPhone,
    digitsOnly,
    query: { $or: orConditions },
  };
};

export const UAE_ONLY_ACCOUNT_PHONE_ERROR =
  "Only UAE (+971) phone numbers are accepted to create a new account.";

/**
 * Validates that a phone number is a real UAE (+971 / AE) phone number.
 * Rejects any phone number outside the United Arab Emirates.
 */
export const validateUaePhoneNumber = (phone) => {
  const raw = String(phone || "").trim();
  if (!raw) {
    return {
      valid: false,
      isForeign: false,
      message: "UAE (+971) phone number is required.",
    };
  }

  const compact = raw.replace(/[\s\-().]/g, "");
  let normalizedInput = compact;

  if (normalizedInput.startsWith("00")) {
    normalizedInput = `+${normalizedInput.slice(2)}`;
  }

  // Explicitly detect foreign calling codes immediately
  if (normalizedInput.startsWith("+") && !normalizedInput.startsWith("+971")) {
    return {
      valid: false,
      isForeign: true,
      message: UAE_ONLY_ACCOUNT_PHONE_ERROR,
    };
  }

  // Handle UAE local numbers typed without +971 (e.g. 0501234567 or 501234567 or 971501234567)
  if (!normalizedInput.startsWith("+")) {
    const digitsOnly = normalizedInput.replace(/\D/g, "");
    if (digitsOnly.startsWith("971")) {
      normalizedInput = `+${digitsOnly}`;
    } else if (digitsOnly.length === 10 && digitsOnly.startsWith("0")) {
      normalizedInput = `+971${digitsOnly.slice(1)}`;
    } else if (digitsOnly.length === 9 && /^[2-9]/.test(digitsOnly)) {
      normalizedInput = `+971${digitsOnly}`;
    } else {
      normalizedInput = `+${digitsOnly}`;
    }
  }

  if (!normalizedInput.startsWith("+971")) {
    return {
      valid: false,
      isForeign: true,
      message: UAE_ONLY_ACCOUNT_PHONE_ERROR,
    };
  }

  try {
    const parsed = parsePhoneNumber(normalizedInput);
    if (
      parsed &&
      parsed.country === "AE" &&
      String(parsed.countryCallingCode) === "971" &&
      parsed.isValid()
    ) {
      return {
        valid: true,
        isForeign: false,
        formattedPhone: parsed.number,
        country: "AE",
      };
    }
    if (parsed && parsed.country && parsed.country !== "AE") {
      return {
        valid: false,
        isForeign: true,
        message: UAE_ONLY_ACCOUNT_PHONE_ERROR,
      };
    }
  } catch {
    // fall through to invalid UAE number message
  }

  return {
    valid: false,
    isForeign: false,
    message: "Please enter a valid UAE (+971) phone number (e.g. +971 50 123 4567).",
  };
};

export default formatPhoneNumber;
