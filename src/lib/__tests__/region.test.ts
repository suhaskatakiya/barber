import { describe, expect, it } from "vitest";
import { REGIONS } from "@/config/regions";
import { detectRegionFromLocales, formatRegionPrice } from "@/lib/region";

describe("region detection and pricing", () => {
  it("detects India from en-IN or hi-IN locales", () => {
    expect(detectRegionFromLocales(["en-IN"])).toBe("IN");
    expect(detectRegionFromLocales(["hi-IN", "en-US"])).toBe("IN");
  });

  it("detects UK from en-GB", () => {
    expect(detectRegionFromLocales(["en-GB"])).toBe("UK");
  });

  it("detects EU from EU country locales", () => {
    expect(detectRegionFromLocales(["en-IE"])).toBe("EU");
    expect(detectRegionFromLocales(["de-DE"])).toBe("EU");
    expect(detectRegionFromLocales(["fr-FR"])).toBe("EU");
    expect(detectRegionFromLocales(["es"])).toBe("EU");
  });

  it("detects US from en-US and falls back to US for unknown locales", () => {
    expect(detectRegionFromLocales(["en-US"])).toBe("US");
    expect(detectRegionFromLocales(["ja-JP"])).toBe("US");
    expect(detectRegionFromLocales([])).toBe("US");
    expect(detectRegionFromLocales(undefined)).toBe("US");
  });

  it("maps required privacy labels and currencies for all four markets", () => {
    expect(REGIONS.US.currency).toBe("USD");
    expect(REGIONS.EU.currency).toBe("EUR");
    expect(REGIONS.EU.privacyLabel).toBe("GDPR");
    expect(REGIONS.UK.currency).toBe("GBP");
    expect(REGIONS.UK.privacyLabel).toBe("UK GDPR");
    expect(REGIONS.IN.currency).toBe("INR");
    expect(REGIONS.IN.privacyLabel).toBe("India DPDP");
  });

  it("formats regional prices with currency symbols", () => {
    expect(formatRegionPrice(REGIONS.US)).toContain("$");
    expect(formatRegionPrice(REGIONS.EU)).toContain("€");
    expect(formatRegionPrice(REGIONS.UK)).toContain("£");
    expect(formatRegionPrice(REGIONS.IN)).toContain("₹");
  });
});

