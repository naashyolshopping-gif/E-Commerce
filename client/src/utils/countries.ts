export interface CountryOption {
  code: string;
  name: string;
}

export const UAE_COUNTRY_CODE = "AE";
export const UAE_COUNTRY_NAME = "United Arab Emirates";

export const UAE_EMIRATES: string[] = [
  "Dubai",
  "Abu Dhabi",
  "Sharjah",
  "Ajman",
  "Ras Al Khaimah",
  "Fujairah",
  "Umm Al Quwain",
  "Al Ain",
];

// Delivery is restricted strictly to domestic UAE orders only.
export const COUNTRIES: CountryOption[] = [
  { code: UAE_COUNTRY_CODE, name: UAE_COUNTRY_NAME },
];

export const getCountryNameByCode = (code?: string): string => {
  const clean = String(code || "").trim().toUpperCase();
  return COUNTRIES.find((c) => c.code === clean)?.name || "";
};

export const getCountryCodeByName = (name?: string): string => {
  const clean = String(name || "").trim().toLowerCase();
  if (!clean) return "";
  if (clean === "uae" || clean === "ae" || clean === "united arab emirates") {
    return UAE_COUNTRY_CODE;
  }
  return COUNTRIES.find((c) => c.name.toLowerCase() === clean || c.code.toLowerCase() === clean)?.code || "";
};
