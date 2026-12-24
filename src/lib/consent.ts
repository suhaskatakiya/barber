import type { ConsentState } from "@/lib/types";

export const CONSENT_VERSION = "2026-12-v1";

/**
 * Returns true only when both mandatory consents are explicitly accepted.
 * Optional marketing consent is never required.
 */
export function hasRequiredConsent(consent: ConsentState): boolean {
  return consent.isAdult18Plus === true && consent.briefOnlyConsent === true;
}
