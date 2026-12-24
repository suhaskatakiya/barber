import { BRAND_NAME } from "@/config/brand";

export const FLOW_STEPS = [
  { path: "/start", label: "Consent" },
  { path: "/capture", label: "Photos" },
  { path: "/preferences", label: "Preferences" },
  { path: "/previews", label: "Previews" },
  { path: "/brief", label: "Brief" },
] as const;

export const PRIVACY_DISCLOSURE_COPY = {
  mockBadge: "Mock preview mode",
  mockBody: `${BRAND_NAME} is currently running in mock mode. Your photos stay in browser memory only and are not sent to Google Gemini or stored on ${BRAND_NAME}'s server.`,
  liveBadge: "Live AI preview mode (Google Gemini)",
  liveBody: `When you request previews in live mode, only your cropped, EXIF-stripped front photo is temporarily transmitted through ${BRAND_NAME}'s server to Google Gemini to generate illustrative previews. ${BRAND_NAME} does not store your input or output photos on its server. Your 45° side reference photo stays on your device and is not sent to Google. Temporary transmission to Google is subject to Google's applicable data handling and retention terms.`,
  unknownBadge: "How photos are handled",
  unknownBody: `Photos are cropped and EXIF-stripped on your device and kept in browser memory only. In mock mode, photos stay on your device. If live AI previews (Google Gemini) are enabled, only your front photo is temporarily transmitted through ${BRAND_NAME}'s server to Google Gemini — ${BRAND_NAME} does not store photos on its server, your 45° side photo stays on your device, and transmission to Google is subject to Google's applicable data handling and retention terms.`,
  legalPendingNote:
    "Regional privacy notices below are informational drafts and do not constitute formal legal certification or verified regulatory compliance.",
};

export const CONSENT_GATE_COPY = {
  heading: "Consent required before continuing",
  body: `Please confirm you are 18+ and review how ${BRAND_NAME} handles your photos before uploading photos, selecting preferences, or generating previews.`,
  cta: "Go to consent step",
  homeLink: "Back to home",
};

export const LANDING_COPY = {
  eyebrow: "For your next barber visit",
  headline: "Tell your barber exactly what you want.",
  subheadline:
    "Capture two quick photos on your device, pick clear beard terms, review labeled previews, and leave with a printable one-page brief.",
  cta: "Start my brief",
  privacyLine: `Photos are cropped and EXIF-stripped on your device. ${BRAND_NAME} does not store photos on its server. In mock mode photos stay on-device; if live Gemini previews are enabled, only the front photo is temporarily sent to Google Gemini.`,
  stepsHeading: "How it works",
  steps: [
    {
      number: "01",
      title: "Snap front + 45° photos",
      body: "Use your camera or pick photos from your device. Cropped locally with EXIF metadata removed.",
    },
    {
      number: "02",
      title: "Pick clear beard terms",
      body: "Choose length, shape, upkeep time, neckline, cheek line, and short notes your barber can act on.",
    },
    {
      number: "03",
      title: "Print or save your brief",
      body: "Review two illustrative previews and carry a plain-language one-page sheet to the chair.",
    },
  ],
  commitmentsHeading: "Built for plain clarity",
  commitments: [
    "No ratings or attractiveness scores.",
    "Previews aim to change beard only — never face shape or skin tone.",
    "No skin or medical advice.",
  ],
};

export const START_COPY = {
  heading: "Before we begin",
  intro: `Confirm you are 18+ and review how ${BRAND_NAME} handles photos in the active preview mode before continuing.`,
  ageLabel: "I confirm I am 18 years old or older.",
  coreConsentLabel:
    "I agree that my photos are used only to create my barber brief (including temporary front-photo processing by Google Gemini if live AI previews are enabled).",
  coreConsentHelp: `EXIF metadata is stripped on your device before use. ${BRAND_NAME} does not store photos on its server, and your 45° side reference photo always stays on your device. Deleting your photos or refreshing clears browser memory.`,
  marketingLabel: "Optional: Allow my photos to be used in marketing examples.",
  marketingHelp:
    "Unchecked by default. This consent is completely separate from creating your brief and can be revoked at any time here or on the Privacy page.",
  privacyBannerTitle: "Regional privacy reference",
  validationError:
    "Please confirm you are 18+ and agree that your photos are used only to make your brief.",
  cta: "Continue to photos",
  back: "Back",
};

export const CAPTURE_COPY = {
  heading: "Add two quick angles",
  intro:
    "A front view and a 45° side view help clarify sideburn blend, cheek height, and neckline curve.",
  memoryNote: `Photos are cropped and re-encoded on your device (EXIF removed) and kept in browser memory only. Your 45° side photo stays on your device as barber reference; when live Gemini previews are enabled, only your front photo is temporarily sent to Google Gemini when you continue to previews.`,
  frontTitle: "Front view",
  frontHint: "Look straight ahead with neutral expression and even light.",
  sideTitle: "45° side view",
  sideHint:
    "Turn your head halfway to either side so your jawline and cheek are visible. Stays on your device.",
  openCamera: "Use camera",
  openingCamera: "Starting camera…",
  captureShot: "Take photo",
  cancelCamera: "Cancel camera",
  uploadFallback: "Choose photo",
  replacePhoto: "Replace",
  retakeCameraHint: "Preview is mirrored; saved photo keeps true orientation.",
  processingPhoto: "Cropping & stripping EXIF metadata on device…",
  cameraUnavailable:
    "Camera access isn't available here (check browser permissions or HTTPS). Please choose a photo from your device instead.",
  processingError:
    "Could not process that image. Please try a standard JPEG, PNG, or WebP photo.",
  croppedBadge: "EXIF stripped · In memory",
  deleteButton: "Delete my photos",
  deletedNotice: "All photos and generated previews were deleted from memory.",
  allowanceExhaustedNotice:
    "Preview allowance used for this session (2 initial previews + 1 retry max). Replacing the 45° reference photo keeps existing previews valid; replacing your front photo updates your brief only.",
  requireBothError: "Please add both a front photo and a 45° side photo to continue.",
  cta: "Continue to preferences",
  back: "Back",
};

export const PREFERENCES_COPY = {
  heading: "Describe your beard",
  intro:
    "Pick the terms closest to what you want. You can add short notes for your barber.",
  lengthLabel: "Length",
  shapeLabel: "Shape",
  upkeepLabel: "Daily upkeep",
  necklineLabel: "Neckline",
  cheeklineLabel: "Cheek line",
  notesLabel: "Extra notes for your barber",
  notesPlaceholder:
    "Example: Keep the mustache off my upper lip. Leave slightly more fullness on the chin.",
  notesHint: "Plain grooming notes only (no medical or skin requests).",
  maxNotesChars: 300,
  allowanceExhaustedNotice:
    "Preview allowance used for this session (2 initial previews + 1 retry max). Changes here will still update your printable barber brief, without generating new AI previews.",
  cta: "Generate previews",
  ctaAllowanceUsed: "Continue to previews",
  back: "Back",
};

export const PREVIEWS_COPY = {
  heading: "Choose a direction",
  intro:
    "Compare two illustrative previews based on your preferences, then check the in-person notes with your barber.",
  illustrativeBadge: "Illustrative preview",
  beardOnlyNote: `Beard-only preview: edits aim to keep your face shape, lighting, and skin tone unchanged. Your 45° photo stays on-device as a barber reference. ${BRAND_NAME} does not store photos on its server.`,
  loadingHeading: "Preparing your illustrative previews…",
  loadingBody: `Applying your length, shape, and line cues. ${BRAND_NAME} does not store your photos on its server.`,
  errorHeading: "Could not generate previews",
  errorBody:
    "Something interrupted preview generation. Your photos and preferences are still in browser memory.",
  partialErrorNotice:
    "One preview loaded successfully and is ready to use. You can retry the failed preview or continue with the available option.",
  oneRetryHint:
    "You have 1 retry available for this session — choose which option to retry.",
  retryButton: "Try again",
  retryOptionLabel: (label: string) => `Retry ${label}`,
  retryingLabel: "Retrying…",
  failedOptionHeading: (label: string) => `${label} could not be generated`,
  retryExhaustedNote: "Retry limit reached for this session. Please try again later.",
  allowanceExhaustedHeading: "Preview allowance used for this session",
  allowanceExhaustedBody:
    "You have used this session's preview allowance (up to 2 initial previews plus 1 retry). Your latest photo and preference edits are saved in browser memory for your printable barber brief.",
  staleEditedNotice:
    "Previous previews are hidden because you changed your front photo or preferences after generating them.",
  continueToBriefCta: "Continue to printable brief",
  simulateErrorLabel: "Test retry state",
  selectButton: "Use this option",
  selectedBadge: "Selected",
  feasibilityHeading: "Feasibility note",
  checkInPersonHeading: "What your barber should check in person",
  missingPhotosHeading: "Photos needed first",
  missingPhotosBody: "Add your front and 45° photos before viewing previews.",
  goToCapture: "Go to capture",
  cta: "View printable brief",
  back: "Back to preferences",
};

export const BRIEF_COPY = {
  heading: "Barber Brief",
  subtitle: "Hand this screen or printed sheet to your barber before the trim starts.",
  illustrativeBadge: "Illustrative preview",
  instructionHeading: "Plain-language instruction",
  termsHeading: "Selected terms",
  notesHeading: "Your notes",
  noNotes: "No extra notes added.",
  stalePreviewOmittedNote:
    "Preview image omitted because your front photo or beard settings changed after previews were generated. The instructions below reflect your latest choices.",
  checkInPersonHeading: "Check in person before cutting",
  disclaimer:
    "Illustrative preview only — not a guarantee of final density or growth. No attractiveness ratings or medical advice included.",
  printButton: "Print / Save as PDF",
  deletePhotosButton: "Delete my photos",
  startOverButton: "Start over",
  emptyHeading: "No brief ready yet",
  emptyBody: "Complete the quick flow to build your printable barber brief.",
  emptyCta: "Start a new brief",
  back: "Back to previews",
};

export const FOOTER_COPY = {
  regionLabel: "Region & currency",
  placeholderPricePrefix: "Planned",
  adultsOnly: "Adults 18+ only",
  memoryPrivacy: "No server photo storage · 45° photo stays on-device",
  privacyLink: "Privacy",
  termsLink: "Terms",
  marketingConsentLink: "Marketing consent",
};
