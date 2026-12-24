"use client";

import React, { useMemo } from "react";
import { AsYouType, parsePhoneNumber, CountryCode } from "libphonenumber-js";
import { Input } from "./ui/input";

export const getCountryFlag = (countryCode?: string) => {
  if (!countryCode || countryCode.length !== 2) return "🌐";
  const codePoints = countryCode
    .toUpperCase()
    .split("")
    .map((char) => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
};

export const getCountryName = (countryCode?: string): string => {
  if (!countryCode) return "";
  try {
    const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
    return regionNames.of(countryCode) || countryCode;
  } catch {
    return countryCode;
  }
};

const CALLING_CODE_FALLBACKS: Record<string, { country: CountryCode; name: string }> = {
  "1": { country: "US", name: "United States" },
  "44": { country: "GB", name: "United Kingdom" },
  "7": { country: "RU", name: "Russia" },
  "39": { country: "IT", name: "Italy" },
};

export interface PhoneMeta {
  raw: string;
  e164: string;
  countryCode?: string; // numeric dial code e.g. "91", "971", "1"
  isoCountry?: string;  // "IN", "AE", "US"
  countryName?: string; // "India", "United Arab Emirates"
  flag: string;         // "🇮🇳", "🇦🇪"
  isValid: boolean;
  isUae: boolean;
  isForeignBlocked: boolean;
}

export function analyzePhoneNumber(value: string, uaeOnly = false): PhoneMeta {
  let clean = (value || "").trim();
  if (!clean.startsWith("+")) {
    clean = clean ? `+${clean.replace(/\D/g, "")}` : "+";
  }
  const cleanDigits = clean.replace(/[^\d+]/g, "");

  const ayt = new AsYouType();
  ayt.input(cleanDigits);

  let callingCode = ayt.getCallingCode();
  let iso = ayt.getCountry();

  // Ambiguous calling codes fallback (e.g. +1 -> US, +44 -> GB)
  if (!iso && callingCode && CALLING_CODE_FALLBACKS[callingCode]) {
    iso = CALLING_CODE_FALLBACKS[callingCode].country;
  }

  let isValid = false;
  let e164 = cleanDigits;

  try {
    if (cleanDigits.length >= 4) {
      const parsed = parsePhoneNumber(cleanDigits);
      if (parsed) {
        isValid = parsed.isValid();
        callingCode = String(parsed.countryCallingCode);
        iso = parsed.country || iso;
        e164 = parsed.number;
      }
    }
  } catch {
    isValid = false;
  }

  const digitsAfterPlus = cleanDigits.slice(1);
  // Check if user has typed a prefix that cannot possibly be +971
  const matchesUaePrefix =
    digitsAfterPlus === "" ||
    "971".startsWith(digitsAfterPlus) ||
    digitsAfterPlus.startsWith("971");

  const isUae = iso === "AE" && String(callingCode) === "971";
  const isForeignBlocked = Boolean(
    uaeOnly &&
      digitsAfterPlus.length > 0 &&
      (!matchesUaePrefix || (iso && iso !== "AE") || (callingCode && String(callingCode) !== "971"))
  );

  const effectiveValid = uaeOnly ? isValid && isUae && !isForeignBlocked : isValid;

  return {
    raw: value,
    e164,
    countryCode: callingCode ? String(callingCode) : undefined,
    isoCountry: iso,
    countryName: getCountryName(iso),
    flag: getCountryFlag(iso),
    isValid: effectiveValid,
    isUae,
    isForeignBlocked,
  };
}

interface InternationalPhoneInputProps {
  id?: string;
  value: string;
  onChange: (value: string, meta: PhoneMeta) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  autoFocus?: boolean;
  uaeOnly?: boolean;
  helperText?: string;
}

export default function InternationalPhoneInput({
  id = "phone-input",
  value,
  onChange,
  placeholder,
  disabled = false,
  required = false,
  className = "",
  autoFocus = false,
  uaeOnly = false,
  helperText,
}: InternationalPhoneInputProps) {
  const effectivePlaceholder =
    placeholder || (uaeOnly ? "+971 50 123 4567" : "+971 50 123 4567 or +91 81294 29517");

  const meta: PhoneMeta = useMemo(() => analyzePhoneNumber(value, uaeOnly), [value, uaeOnly]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let inputVal = e.target.value;

    // Ensure it always begins with +
    if (!inputVal.startsWith("+")) {
      inputVal = `+${inputVal.replace(/\D/g, "")}`;
    } else {
      // Allow only + and digits or spaces
      inputVal = `+${inputVal.slice(1).replace(/[^\d\s]/g, "")}`;
    }

    // Limit maximum length to 20 characters
    if (inputVal.length > 20) return;

    onChange(inputVal, analyzePhoneNumber(inputVal, uaeOnly));
  };

  return (
    <div className="space-y-1.5 w-full">
      {/* Country Identified Banner / Pill displayed right above and before the phone input */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-medium">
          {meta.isForeignBlocked ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 text-xs font-semibold">
              <span>🚫</span>
              <span>UAE (+971) numbers only</span>
            </span>
          ) : meta.countryName ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold animate-in fade-in duration-200">
              <span className="text-base leading-none">{meta.flag}</span>
              <span>{meta.countryName}</span>
              <span className="text-muted-foreground font-mono">
                (+{meta.countryCode})
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted text-muted-foreground border border-border text-xs">
              <span className="text-sm">{uaeOnly ? "🇦🇪" : "🌐"}</span>
              <span>{uaeOnly ? "United Arab Emirates (+971) only" : "Type country code with '+'"}</span>
            </span>
          )}
        </div>

        {meta.isValid && (
          <span className="text-emerald-600 dark:text-emerald-400 font-medium text-[11px] flex items-center gap-1 shrink-0">
            ✓ {uaeOnly ? "Valid UAE Number" : "Valid Number"}
          </span>
        )}
      </div>

      {/* Phone Number Input */}
      <div className="relative">
        <Input
          id={id}
          type="tel"
          value={value}
          onChange={handleInputChange}
          placeholder={effectivePlaceholder}
          disabled={disabled}
          required={required}
          autoFocus={autoFocus}
          className={`h-11 font-mono tracking-wide text-base ${
            meta.isForeignBlocked ? "border-red-500 focus-visible:ring-red-500" : ""
          } ${className}`}
        />
      </div>

      {meta.isForeignBlocked ? (
        <p className="text-xs text-red-600 dark:text-red-400 font-medium">
          Only UAE (+971) phone numbers can create a new account. Existing users with other country codes can continue signing in on the Login tab.
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          {helperText ? (
            helperText
          ) : uaeOnly ? (
            <>
              Only <strong className="text-foreground">UAE (+971)</strong> phone numbers are accepted to create a new account (e.g. <strong className="text-foreground">+971 50 123 4567</strong>).
            </>
          ) : (
            <>
              Country code is required (e.g. <strong className="text-foreground">+971</strong> for UAE, <strong className="text-foreground">+91</strong> for India, <strong className="text-foreground">+1</strong> for USA)
            </>
          )}
        </p>
      )}
    </div>
  );
}
