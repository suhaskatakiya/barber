import { describe, expect, it } from "vitest";
import { GOOGLE_POLICY_LINKS, LEGAL_PLACEHOLDERS } from "@/config/legal";
import {
  MARKETING_CONSENT_COPY,
  PRIVACY_PAGE_COPY,
  TERMS_PAGE_COPY,
} from "@/content/legal";
import { hasRequiredConsent } from "@/lib/consent";
import { appReducer, createInitialState } from "@/lib/store";

describe("marketing consent lifecycle and independence", () => {
  it("defaults optional marketing consent to false and allows granting/revoking without affecting essential consent", () => {
    let state = createInitialState();
    expect(state.consent.marketingPhotoConsent).toBe(false);
    expect(hasRequiredConsent(state.consent)).toBe(false);

    // Grant essential consents only
    state = appReducer(state, {
      type: "SET_CONSENT",
      patch: { isAdult18Plus: true, briefOnlyConsent: true },
    });
    expect(state.consent.marketingPhotoConsent).toBe(false);
    expect(hasRequiredConsent(state.consent)).toBe(true);

    // Grant optional marketing consent separately
    state = appReducer(state, {
      type: "SET_CONSENT",
      patch: { marketingPhotoConsent: true },
    });
    expect(state.consent.marketingPhotoConsent).toBe(true);
    expect(state.consent.isAdult18Plus).toBe(true);
    expect(state.consent.briefOnlyConsent).toBe(true);

    // Revoke marketing consent immediately — essential consent remains intact
    state = appReducer(state, {
      type: "SET_CONSENT",
      patch: { marketingPhotoConsent: false },
    });
    expect(state.consent.marketingPhotoConsent).toBe(false);
    expect(hasRequiredConsent(state.consent)).toBe(true);
  });

  it("resets marketing consent on RESET_ALL and never silently enables it on DELETE_PHOTOS", () => {
    let state = createInitialState();
    state = appReducer(state, {
      type: "SET_CONSENT",
      patch: {
        isAdult18Plus: true,
        briefOnlyConsent: true,
        marketingPhotoConsent: true,
      },
    });

    const afterDelete = appReducer(state, { type: "DELETE_PHOTOS" });
    expect(afterDelete.consent.marketingPhotoConsent).toBe(true);

    const afterReset = appReducer(afterDelete, { type: "RESET_ALL" });
    expect(afterReset.consent.marketingPhotoConsent).toBe(false);
    expect(afterReset.consent.isAdult18Plus).toBe(false);
    expect(afterReset.consent.briefOnlyConsent).toBe(false);
  });
});

describe("privacy and terms page content", () => {
  it("documents the complete photo flow, retention uncertainty, and regional sections accurately", () => {
    const serialized = JSON.stringify(PRIVACY_PAGE_COPY).toLowerCase();

    expect(serialized).toContain("exif");
    expect(serialized).toContain("front photo");
    expect(serialized).toContain("google gemini");
    expect(serialized).toContain("does not save input photos");
    expect(serialized).toContain("45° side photo is never sent");
    expect(serialized).toContain("mock mode");
    expect(serialized).toContain("55 days");
    expect(serialized).toContain("store: false");
    expect(serialized).toContain("not a zero data retention guarantee");
    expect(serialized).toContain("united states");
    expect(serialized).toContain("european union");
    expect(serialized).toContain("united kingdom");
    expect(serialized).toContain("india");
    expect(serialized).toContain("legal review");
  });

  it("does not invent contact details or claim legal compliance", () => {
    const combined = JSON.stringify({
      PRIVACY_PAGE_COPY,
      TERMS_PAGE_COPY,
      MARKETING_CONSENT_COPY,
    }).toLowerCase();

    expect(LEGAL_PLACEHOLDERS.entityName).toContain("Required");
    expect(LEGAL_PLACEHOLDERS.contactEmail).toContain("example.com");
    expect(LEGAL_PLACEHOLDERS.effectiveDate).toContain("YYYY-MM-DD");
    expect(LEGAL_PLACEHOLDERS.grievanceOfficer).toContain("Required");

    expect(combined).not.toContain("gdpr compliant");
    expect(combined).not.toContain("uk gdpr compliant");
    expect(combined).not.toContain("dpdp compliant");
    expect(combined).not.toContain("fully compliant");
  });

  it("uses verified https URLs for all official Google policy links without old logs-policy slug", () => {
    expect(GOOGLE_POLICY_LINKS.length).toBeGreaterThanOrEqual(6);
    for (const link of GOOGLE_POLICY_LINKS) {
      expect(link.url.startsWith("https://")).toBe(true);
      expect(link.url).not.toContain("logs-policy");
    }
    expect(GOOGLE_POLICY_LINKS.some((l) => l.url.endsWith("/logs-datasets"))).toBe(true);
    expect(GOOGLE_POLICY_LINKS.some((l) => l.url.endsWith("/zdr"))).toBe(true);
  });
});
