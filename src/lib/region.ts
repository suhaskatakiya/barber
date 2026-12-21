import {
  DEFAULT_REGION,
  REGIONS,
  type RegionCode,
  type RegionConfig,
} from "@/config/regions";

function normalizeLocale(locale: string): string {
  return locale.trim().toLowerCase().replace(/_/g, "-");
}

function extractRegionSubtag(normalizedLocale: string): string | null {
  const parts = normalizedLocale.split("-");
  if (parts.length < 2) {
    return null;
  }
  const regionPart = parts.find((part, index) => index > 0 && part.length === 2);
  return regionPart ? regionPart.toUpperCase() : null;
}

/**
 * Detects the closest supported market (US, EU, UK, IN) from browser locales.
 * Falls back to US when no supported locale matches.
 */
export function detectRegionFromLocales(locales?: readonly string[]): RegionCode {
  if (!locales || locales.length === 0) {
    return DEFAULT_REGION;
  }

  const orderedCodes: RegionCode[] = ["IN", "UK", "EU", "US"];

  for (const rawLocale of locales) {
    if (!rawLocale) continue;
    const normalized = normalizeLocale(rawLocale);
    const regionSubtag = extractRegionSubtag(normalized);

    if (regionSubtag) {
      for (const code of orderedCodes) {
        if (REGIONS[code].localeRegions.includes(regionSubtag)) {
          return code;
        }
      }
    }

    for (const code of orderedCodes) {
      if (
        REGIONS[code].localePrefixes.some(
          (prefix) => normalized === prefix || normalized.startsWith(`${prefix}-`)
        )
      ) {
        return code;
      }
    }
  }

  return DEFAULT_REGION;
}

export function getBrowserLocales(): readonly string[] {
  if (typeof navigator === "undefined") {
    return [];
  }
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages;
  }
  return navigator.language ? [navigator.language] : [];
}

export function getRegionConfig(code: RegionCode): RegionConfig {
  return REGIONS[code] ?? REGIONS[DEFAULT_REGION];
}

export function formatRegionPrice(region: RegionConfig): string {
  const formatter = new Intl.NumberFormat(region.currencyLocale, {
    style: "currency",
    currency: region.currency,
    maximumFractionDigits: 0,
  });
  return formatter.format(region.pricing.singleBrief);
}

