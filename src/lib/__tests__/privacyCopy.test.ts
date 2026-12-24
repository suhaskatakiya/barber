import { describe, expect, it } from "vitest";
import { REGIONS } from "@/config/regions";
import {
  CAPTURE_COPY,
  FOOTER_COPY,
  LANDING_COPY,
  PRIVACY_DISCLOSURE_COPY,
  START_COPY,
} from "@/content/copy";
import { hasRequiredConsent } from "@/lib/consent";

describe("privacy disclosure accuracy", () => {
  it("contains no blanket 'nothing is uploaded' or unverified legal compliance claims", () => {
    const allCopy = JSON.stringify({
      PRIVACY_DISCLOSURE_COPY,
      LANDING_COPY,
      START_COPY,
      CAPTURE_COPY,
      FOOTER_COPY,
      REGIONS,
    }).toLowerCase();

    expect(allCopy).not.toContain("nothing is uploaded");
    expect(allCopy).not.toContain("no upload");
    expect(allCopy).not.toContain("gdpr compliant");
    expect(allCopy).not.toContain("gdpr-aligned");
    expect(allCopy).not.toContain("dpdp compliant");
    expect(allCopy).not.toContain("dpdp-aligned");
    expect(allCopy).not.toContain("guaranteed compliant");
  });

  it("accurately describes live Gemini mode, front-only transmission, no server storage, and Google terms", () => {
    const live = PRIVACY_DISCLOSURE_COPY.liveBody.toLowerCase();
    expect(live).toContain("front photo");
    expect(live).toContain("google gemini");
    expect(live).toContain("does not store");
    expect(live).toContain("45° side reference photo stays on your device");
    expect(live).toContain("google's applicable data handling and retention terms");
  });

  it("clearly distinguishes mock mode from live Gemini mode", () => {
    expect(PRIVACY_DISCLOSURE_COPY.mockBadge.toLowerCase()).toContain("mock");
    expect(PRIVACY_DISCLOSURE_COPY.mockBody.toLowerCase()).toContain(
      "not sent to google gemini"
    );
    expect(PRIVACY_DISCLOSURE_COPY.liveBadge.toLowerCase()).toContain("gemini");
  });

  it("notes that regional privacy summaries are pending legal review", () => {
    expect(PRIVACY_DISCLOSURE_COPY.legalPendingNote.toLowerCase()).toContain(
      "do not constitute formal legal certification"
    );
    for (const region of Object.values(REGIONS)) {
      expect(region.privacySummary.toLowerCase()).toContain("legal review");
      expect(region.privacySummary.toLowerCase()).toContain("google gemini");
    }
  });
});

describe("required consent helper", () => {
  it("requires both 18+ and brief-only consent regardless of optional marketing consent", () => {
    expect(
      hasRequiredConsent({
        isAdult18Plus: false,
        briefOnlyConsent: false,
        marketingPhotoConsent: true,
      })
    ).toBe(false);
    expect(
      hasRequiredConsent({
        isAdult18Plus: true,
        briefOnlyConsent: false,
        marketingPhotoConsent: true,
      })
    ).toBe(false);
    expect(
      hasRequiredConsent({
        isAdult18Plus: false,
        briefOnlyConsent: true,
        marketingPhotoConsent: false,
      })
    ).toBe(false);
    expect(
      hasRequiredConsent({
        isAdult18Plus: true,
        briefOnlyConsent: true,
        marketingPhotoConsent: false,
      })
    ).toBe(true);
  });
});
