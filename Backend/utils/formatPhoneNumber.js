import { parsePhoneNumber } from "libphonenumber-js";

/**
 * Normalizes and formats a phone number with country code.
 * Preserves international country codes (e.g. +971..., +1..., +91...).
 * Defaults to +91 (India) if a plain 10-digit number is provided.
 */
export const formatPhoneNumber = (phone, defaultCountryCode = "91") => {
  if (!phone) return null;
  const raw = String(phone).trim();
  const withPlus = raw.startsWith("+") ? raw : `+${raw}`;

  try {
    const parsed = parsePhoneNumber(withPlus);
    if (parsed) {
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

  return raw.startsWith("+") ? raw : `+${digits}`;
};

export default formatPhoneNumber;
