import { BRAND_NAME } from "@/config/brand";

export const FLOW_STEPS = [
  { path: "/start", label: "Consent" },
  { path: "/capture", label: "Photos" },
  { path: "/preferences", label: "Preferences" },
  { path: "/previews", label: "Previews" },
  { path: "/brief", label: "Brief" },
] as const;

export const LANDING_COPY = {
  eyebrow: "For your next barber visit",
  headline: "Tell your barber exactly what you want.",
  subheadline:
    "Capture two quick photos on your device, pick clear beard terms, review labeled previews, and leave with a printable one-page brief.",
  cta: "Start my brief",
  privacyLine:
    "Free preview phase. Photos stay in your browser memory only — EXIF metadata is stripped on-device and nothing is uploaded.",
  stepsHeading: "How it works",
  steps: [
    {
      number: "01",
      title: "Snap front + 45° photos",
      body: "Use your camera or pick photos from your device. Cropped locally with metadata removed.",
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
    "Previews change beard only — never face shape or skin tone.",
    "No skin or medical advice.",
  ],
};

export const START_COPY = {
  heading: "Before we begin",
  intro: `Confirm you are 18+ and review how ${BRAND_NAME} handles photos in this browser session.`,
  ageLabel: "I confirm I am 18 years old or older.",
  coreConsentLabel: "I understand my photos are used only to create my barber brief.",
  coreConsentHelp:
    "In this phase, photos stay strictly in memory on your device, have EXIF metadata removed, and are cleared when you delete them or refresh the page.",
  marketingLabel: "Optional: Allow my photos to be used in marketing examples.",
  marketingHelp:
    "Unchecked by default. This consent is completely separate from creating your brief and can be revoked at any time.",
  privacyBannerTitle: "Applicable privacy notice",
  validationError:
    "Please confirm you are 18+ and agree that your photos are used only to make your brief.",
  cta: "Continue to photos",
  back: "Back",
};

export const CAPTURE_COPY = {
  heading: "Add two quick angles",
  intro:
    "A front view and a 45° side view help clarify sideburn blend, cheek height, and neckline curve.",
  memoryNote:
    "Photos are cropped and re-encoded on your device (EXIF removed) and kept in memory only. Refreshing or deleting clears everything.",
  frontTitle: "Front view",
  frontHint: "Look straight ahead with neutral expression and even light.",
  sideTitle: "45° side view",
  sideHint:
    "Turn your head halfway to either side so your jawline and cheek are visible.",
  openCamera: "Use camera",
  captureShot: "Take photo",
  cancelCamera: "Cancel camera",
  uploadFallback: "Choose photo",
  replacePhoto: "Replace",
  cameraUnavailable:
    "Camera access isn't available here. Please choose a photo from your device instead.",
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
  beardOnlyNote:
    "Beard-only preview: edits aim to keep your face shape, lighting, and skin tone unchanged. Your 45° photo stays on-device as a barber reference.",
  loadingHeading: "Preparing your illustrative previews…",
  loadingBody:
    "Applying your length, shape, and line cues. Photos are not stored on the server.",
  errorHeading: "Could not generate previews",
  errorBody:
    "Something interrupted preview generation. Your photos and preferences are still in memory.",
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
    "You have used this session's preview allowance (up to 2 initial previews plus 1 retry). Your latest photo and preference edits are saved in memory for your printable barber brief.",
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
  memoryPrivacy: "Phase 1: photos stay in memory only",
};
