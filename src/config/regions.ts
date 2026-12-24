import { BRAND_NAME } from "@/config/brand";

export type RegionCode = "US" | "EU" | "UK" | "IN";
export type CurrencyCode = "USD" | "EUR" | "GBP" | "INR";

export interface RegionPriceConfig {
  /** Placeholder one-time brief pack price (whole currency units). Update before launch. */
  singleBrief: number;
  /** Placeholder label describing what the price covers. */
  tierLabel: string;
  /** Whether prices shown are currently placeholders. */
  isPlaceholder: boolean;
}

export interface RegionConfig {
  code: RegionCode;
  label: string;
  currency: CurrencyCode;
  currencyLocale: string;
  privacyLabel: string;
  privacySummary: string;
  localePrefixes: string[];
  localeRegions: string[];
  pricing: RegionPriceConfig;
}

/**
 * Single source of truth for markets, currencies, privacy labels, and pricing.
 * Prices below are placeholders for planning/display until real billing is wired.
 */
export const REGIONS: Record<RegionCode, RegionConfig> = {
  US: {
    code: "US",
    label: "United States",
    currency: "USD",
    currencyLocale: "en-US",
    privacyLabel: "US Privacy Notice",
    privacySummary: `${BRAND_NAME} does not store photos on its server and does not sell photos. In mock mode photos stay on-device; if live Gemini previews are enabled, only the front photo is temporarily sent to Google Gemini under Google's applicable terms. Formal legal review is pending.`,
    localePrefixes: ["en-us"],
    localeRegions: ["US"],
    pricing: {
      singleBrief: 5,
      tierLabel: "Preview pack (planned)",
      isPlaceholder: true,
    },
  },
  EU: {
    code: "EU",
    label: "European Union",
    currency: "EUR",
    currencyLocale: "en-IE",
    privacyLabel: "GDPR",
    privacySummary: `Reference label for EU users (GDPR). Photos are EXIF-stripped on-device and not stored on ${BRAND_NAME}'s server; marketing consent is separate. If live Gemini previews are enabled, only the front photo is temporarily transmitted to Google Gemini under Google's terms. Legal review of GDPR compliance and international transfers is pending.`,
    localePrefixes: ["en-ie", "de", "fr", "es", "it", "nl", "pt", "pl", "sv", "da", "fi"],
    localeRegions: [
      "AT",
      "BE",
      "BG",
      "HR",
      "CY",
      "CZ",
      "DK",
      "EE",
      "FI",
      "FR",
      "DE",
      "GR",
      "HU",
      "IE",
      "IT",
      "LV",
      "LT",
      "LU",
      "MT",
      "NL",
      "PL",
      "PT",
      "RO",
      "SK",
      "SI",
      "ES",
      "SE",
    ],
    pricing: {
      singleBrief: 5,
      tierLabel: "Preview pack (planned)",
      isPlaceholder: true,
    },
  },
  UK: {
    code: "UK",
    label: "United Kingdom",
    currency: "GBP",
    currencyLocale: "en-GB",
    privacyLabel: "UK GDPR",
    privacySummary: `Reference label for UK users (UK GDPR). Photos are EXIF-stripped on-device and not stored on ${BRAND_NAME}'s server; marketing consent is separate. If live Gemini previews are enabled, only the front photo is temporarily transmitted to Google Gemini under Google's terms. Legal review of UK GDPR compliance and international transfers is pending.`,
    localePrefixes: ["en-gb"],
    localeRegions: ["GB", "UK"],
    pricing: {
      singleBrief: 4,
      tierLabel: "Preview pack (planned)",
      isPlaceholder: true,
    },
  },
  IN: {
    code: "IN",
    label: "India",
    currency: "INR",
    currencyLocale: "en-IN",
    privacyLabel: "India DPDP",
    privacySummary: `Reference label for India users (DPDP Act). Photos are EXIF-stripped on-device and not stored on ${BRAND_NAME}'s server; marketing consent is separate. If live Gemini previews are enabled, only the front photo is temporarily transmitted to Google Gemini under Google's terms. Legal review of India DPDP compliance is pending.`,
    localePrefixes: ["en-in", "hi", "ta", "te", "kn", "ml", "mr", "bn", "gu"],
    localeRegions: ["IN"],
    pricing: {
      singleBrief: 199,
      tierLabel: "Preview pack (planned)",
      isPlaceholder: true,
    },
  },
};

export const REGION_LIST: RegionConfig[] = [
  REGIONS.US,
  REGIONS.EU,
  REGIONS.UK,
  REGIONS.IN,
];

export const DEFAULT_REGION: RegionCode = "US";
