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
}

export default function InternationalPhoneInput({
  id = "phone-input",
  value,
  onChange,
  placeholder = "+91 81294 29517 or +971 50 123 4567",
  disabled = false,
  required = false,
  className = "",
  autoFocus = false,
}: InternationalPhoneInputProps) {
  // Analyze current input with libphonenumber-js
  const meta: PhoneMeta = useMemo(() => {
    let clean = (value || "").trim();
    if (!clean.startsWith("+")) {
      clean = clean ? `+${clean.replace(/\D/g, "")}` : "+";
    }

    const ayt = new AsYouType();
    ayt.input(clean);

    let callingCode = ayt.getCallingCode();
    let iso = ayt.getCountry();

    // Ambiguous calling codes fallback (e.g. +1 -> US, +44 -> GB)
    if (!iso && callingCode && CALLING_CODE_FALLBACKS[callingCode]) {
      iso = CALLING_CODE_FALLBACKS[callingCode].country;
    }

    let isValid = false;
    let e164 = clean.replace(/[^\d+]/g, "");

    try {
      if (clean.length >= 4) {
        const parsed = parsePhoneNumber(clean);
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

    const flag = getCountryFlag(iso);
    const countryName = getCountryName(iso);

    return {
      raw: value,
      e164,
      countryCode: callingCode ? String(callingCode) : undefined,
      isoCountry: iso,
      countryName,
      flag,
      isValid,
    };
  }, [value]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let inputVal = e.target.value;

    // Ensure it always begins with +
    if (!inputVal.startsWith("+")) {
      inputVal = `+${inputVal.replace(/\D/g, "")}`;
    } else {
      // Allow only + and digits or spaces
      inputVal = `+${inputVal.slice(1).replace(/[^\d\s]/g, "")}`;
    }

    // Limit maximum length to 18 characters (standard E.164 is max 15 digits + 1 plus sign + spaces)
    if (inputVal.length > 20) return;

    // Extract meta to provide upstream
    const cleanDigits = inputVal.replace(/[^\d+]/g, "");
    const ayt = new AsYouType();
    ayt.input(cleanDigits);

    let callingCode = ayt.getCallingCode();
    let iso = ayt.getCountry();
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

    onChange(inputVal, {
      raw: inputVal,
      e164,
      countryCode: callingCode ? String(callingCode) : undefined,
      isoCountry: iso,
      countryName: getCountryName(iso),
      flag: getCountryFlag(iso),
      isValid,
    });
  };

  return (
    <div className="space-y-1.5 w-full">
      {/* Country Identified Banner / Pill displayed right above and before the phone input */}
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 font-medium">
          {meta.countryName ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold animate-in fade-in duration-200">
              <span className="text-base leading-none">{meta.flag}</span>
              <span>{meta.countryName}</span>
              <span className="text-muted-foreground font-mono">
                (+{meta.countryCode})
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted text-muted-foreground border border-border text-xs">
              <span className="text-sm">🌐</span>
              <span>Type country code with &apos;+&apos;</span>
            </span>
          )}
        </div>

        {meta.isValid && (
          <span className="text-emerald-600 dark:text-emerald-400 font-medium text-[11px] flex items-center gap-1">
            ✓ Valid Number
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
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          autoFocus={autoFocus}
          className={`h-11 font-mono tracking-wide text-base ${className}`}
        />
      </div>

      <p className="text-[11px] text-muted-foreground">
        Country code is required (e.g. <strong className="text-foreground">+91</strong> for India, <strong className="text-foreground">+971</strong> for UAE, <strong className="text-foreground">+1</strong> for USA)
      </p>
    </div>
  );
}

