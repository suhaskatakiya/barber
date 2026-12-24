import { BRAND_NAME } from "@/config/brand";
import { LEGAL_PLACEHOLDERS } from "@/config/legal";

export const MARKETING_CONSENT_COPY = {
  heading: "Optional marketing photo consent",
  description: `This consent is completely optional and separate from creating your barber brief. Changing it never affects your 18+ confirmation or brief-only consent, and revocation takes effect immediately in this browser session.`,
  statusGranted: "Granted for this session",
  statusNotGranted: "Not granted",
  grantLabel: "Allow optional marketing use of my photos (session preference)",
  revokeButton: "Revoke marketing consent",
  revokedFeedback: "Optional marketing consent revoked immediately.",
  grantedFeedback:
    "Optional marketing consent granted for this session. You can revoke it here at any time.",
  persistenceNote: `Stored in browser memory only (no cookies, localStorage, sessionStorage, or server database yet). Refreshing the page resets this preference to unchecked.`,
  startNote: `Note: ${BRAND_NAME} does not currently upload or store marketing photos anywhere. This toggle is provided as a separate, revocable preference control.`,
};

export const PRIVACY_PAGE_COPY = {
  eyebrow: "Privacy Notice (Draft — Legal Review Pending)",
  title: `${BRAND_NAME} Privacy Notice`,
  intro: `This page explains how ${BRAND_NAME} currently handles photos, preferences, and optional consents in the app. Formal legal review has not been completed; placeholders below must be filled in before commercial launch.`,
  placeholdersHeading: "Required owner & legal details (placeholders)",
  placeholders: [
    { label: "Legal entity", value: LEGAL_PLACEHOLDERS.entityName },
    { label: "Privacy contact", value: LEGAL_PLACEHOLDERS.contactEmail },
    { label: "Registered address", value: LEGAL_PLACEHOLDERS.postalAddress },
    { label: "Effective date", value: LEGAL_PLACEHOLDERS.effectiveDate },
    {
      label: "India DPDP grievance contact",
      value: LEGAL_PLACEHOLDERS.grievanceOfficer,
    },
    { label: "Last technical review", value: LEGAL_PLACEHOLDERS.lastReviewedDate },
  ],
  photoFlowHeading: "How your photos move through the app",
  photoFlowSteps: [
    {
      title: "1. On-device cropping and EXIF removal",
      body: "Photos captured via camera or selected from your device are cropped to a 3:4 portrait frame (600×800 JPEG) inside your browser using an HTML canvas. Re-encoding strips EXIF, GPS, and camera metadata before the photo enters app memory.",
    },
    {
      title: "2. Browser memory only (no browser persistence)",
      body: `Photos and preferences stay in React memory only. ${BRAND_NAME} does not write photos to localStorage, sessionStorage, IndexedDB, or cookies. Selecting "Delete my photos" or refreshing the page clears browser memory immediately.`,
    },
    {
      title: "3. Mock mode vs. live Gemini mode",
      body: `In mock mode (default when no API key is configured), photos stay strictly on your device and are not sent to any AI service. When live Gemini previews are enabled, only your cropped, EXIF-stripped front photo is temporarily transmitted through ${BRAND_NAME}'s server route (/api/preview) to Google Gemini.`,
    },
    {
      title: "4. 45° reference photo stays on your device",
      body: "Your 45° side photo is never sent to Google Gemini or included in the /api/preview request payload. It stays in browser memory only for side-by-side display and printing inside your brief.",
    },
    {
      title: "5. No BeardBrief server-side photo storage",
      body: `${BRAND_NAME} does not save input photos or generated preview images to disk, databases, or cloud storage buckets. Operational server logs record only timestamp, provider name, status, duration, and error code — never images, prompts, session IDs, or API keys.`,
    },
  ],
  modeComparisonHeading: "Mock mode vs. live Gemini mode",
  modeComparisonRows: [
    {
      aspect: "Front photo leaves device?",
      mock: "No — stays in browser memory only",
      live: "Yes — sent temporarily to /api/preview and Google Gemini",
    },
    {
      aspect: "45° side photo leaves device?",
      mock: "No — stays on-device",
      live: "No — always stays on-device",
    },
    {
      aspect: "Stored on BeardBrief server?",
      mock: "No",
      live: "No — discarded after response",
    },
    {
      aspect: "Subject to Google API terms?",
      mock: "No",
      live: "Yes — Google's applicable data handling and retention terms",
    },
  ],
  thirdPartyHeading: "Third-party processing & retention uncertainty",
  thirdPartyBullets: [
    "When live AI previews are enabled, temporary processing uses Google's Gemini Developer API (not consumer Gemini Apps).",
    "On Google's Unpaid/Free Tier (outside EEA, Switzerland, and UK), Google states submitted content may be used for product improvement and reviewed by humans. Live testing with real photos must use a Paid Tier billing-enabled project only.",
    "Even on Paid Services, Google states prompts/outputs may be retained temporarily for abuse monitoring (documentation references 55 days), and Zero Data Retention (ZDR) is not automatic without stateless usage plus project-level exemption approval.",
    "Google's logging documentation notes that new paid projects created on or after October 26, 2026 may have request storage/logging (store=true) enabled by default unless disabled. BeardBrief sends store: false on each generateContent request as a per-request opt-out, but you should still verify AI Studio project settings before any live launch. This is not a Zero Data Retention guarantee because separate abuse-monitoring logs may still apply.",
    "Exact retention behavior for raw image bytes inside Google's abuse-monitoring logs, and hosting/edge request-body logging (e.g., Vercel), require direct verification before commercial launch.",
    'Google embeds an invisible SynthID digital watermark into generated images by default. Every preview in this app is also visibly labeled "Illustrative preview".',
  ],
  googleLinksHeading: "Official Google documentation & policies",
  googleLinksNote:
    "External links verified on 2026-12-23. Review current wording directly with Google before launch.",
  regionalHeading: "Regional privacy sections (legal review pending)",
  regionalNote: `These summaries are informational drafts only. ${BRAND_NAME} does not claim verified compliance with GDPR, UK GDPR, India DPDP Act, or US privacy laws until reviewed by qualified legal counsel.`,
  regionalSections: [
    {
      id: "us",
      title: "United States (US Privacy Notice — Draft)",
      body: `${BRAND_NAME} does not store photos on its server and does not sell personal information. State-level privacy rights, biometric photo classifications (e.g., state biometric statutes), and contact procedures must be reviewed by counsel before commercial launch.`,
    },
    {
      id: "eu",
      title: "European Union (GDPR Reference — Draft)",
      body: "For EEA users, Google's Gemini API terms require Paid Services. Questions regarding lawful basis, biometric/special-category data assessment (Article 9), data processing addenda (SCCs), and EU data residency (including evaluating Vertex AI) require formal legal review before launch.",
    },
    {
      id: "uk",
      title: "United Kingdom (UK GDPR Reference — Draft)",
      body: "For UK users, Google's Gemini API terms require Paid Services. UK international transfer addenda, ICO-facing transparency wording, and data-subject rights handling require formal legal review before launch.",
    },
    {
      id: "in",
      title: "India (DPDP Act Reference — Draft)",
      body: `Formal review under India's Digital Personal Data Protection (DPDP) Act is pending, including notice requirements, cross-border transfer rules, consent-withdrawal mechanics, and appointing a grievance contact (${LEGAL_PLACEHOLDERS.grievanceOfficer}).`,
    },
  ],
  termsLinkLabel: "Read Terms of Use",
  backHomeLabel: "Back to home",
};

export const TERMS_PAGE_COPY = {
  eyebrow: "Terms of Use (Draft — Legal Review Pending)",
  title: `${BRAND_NAME} Terms of Use`,
  intro: `These draft terms outline how ${BRAND_NAME} is intended to be used during development and preview testing. Final legally binding terms must be drafted or reviewed by qualified counsel before commercial launch.`,
  placeholdersHeading: "Required owner & legal details (placeholders)",
  placeholders: [
    { label: "Legal entity", value: LEGAL_PLACEHOLDERS.entityName },
    { label: "Contact email", value: LEGAL_PLACEHOLDERS.contactEmail },
    { label: "Registered address", value: LEGAL_PLACEHOLDERS.postalAddress },
    { label: "Effective date", value: LEGAL_PLACEHOLDERS.effectiveDate },
    { label: "Governing jurisdiction", value: LEGAL_PLACEHOLDERS.governingJurisdiction },
  ],
  sections: [
    {
      title: "1. Adults 18+ only",
      body: `${BRAND_NAME} is strictly for adults aged 18 and older. You must confirm you are 18+ before uploading photos or generating previews. Do not submit photos of anyone under 18.`,
    },
    {
      title: "2. Illustrative previews only — no guarantees",
      body: 'Generated or mock previews are labeled "Illustrative preview" and are visual planning aids only. Actual haircut or beard results depend on hair density, growth direction, texture, cowlicks, and your barber\'s judgment in person.',
    },
    {
      title: "3. No attractiveness scores or medical advice",
      body: `${BRAND_NAME} does not compute attractiveness ratings, scores, or rankings, and does not provide dermatology, hair-loss, skin, or medical advice.`,
    },
    {
      title: "4. Your photos & acceptable use",
      body: "Only upload photographs of yourself (or photos you have explicit legal permission to use). Do not attempt to bypass consent gates, safety filters, or session call limits, and do not use the service for impersonation, harassment, or unlawful purposes.",
    },
    {
      title: "5. Session preview limits & availability",
      body: "In live preview mode, each browser session is capped at 2 initial preview generations plus 1 retry for a failed call (3 calls hard maximum), alongside a daily service cap. Third-party AI availability and processing times are outside our control.",
    },
    {
      title: "6. Pricing & placeholders",
      body: "Any prices shown in the footer are planned placeholder figures for display only. No billing or payment processing is active in this build.",
    },
    {
      title: "7. Disclaimers & legal review",
      body: `Limitation of liability, warranties, dispute resolution, termination rights, and governing law provisions (${LEGAL_PLACEHOLDERS.governingJurisdiction}) must be finalized by legal counsel before public commercial launch.`,
    },
  ],
  privacyLinkLabel: "Read Privacy Notice",
  backHomeLabel: "Back to home",
};
