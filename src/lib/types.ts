import type { RegionCode } from "@/config/regions";
import type {
  BeardLength,
  BeardShape,
  CheeklineStyle,
  NecklineStyle,
  UpkeepLevel,
} from "@/content/terminology";

export type PhotoAngle = "front" | "side";

export interface CapturedPhoto {
  angle: PhotoAngle;
  dataUrl: string;
  width: number;
  height: number;
  exifStripped: true;
  capturedAt: string;
}

export interface ConsentState {
  isAdult18Plus: boolean;
  briefOnlyConsent: boolean;
  marketingPhotoConsent: boolean;
}

export interface BeardPreferences {
  length: BeardLength;
  shape: BeardShape;
  upkeep: UpkeepLevel;
  neckline: NecklineStyle;
  cheekline: CheeklineStyle;
  notes: string;
}

export type PreviewVariant = "primary" | "softer";

export interface PreviewOption {
  id: string;
  variant: PreviewVariant;
  title: string;
  summary: string;
  /** Always "Illustrative preview" per project guardrails. */
  illustrativeLabel: "Illustrative preview";
  /** Unmodified on-device photo data URL (beard-only guide overlay is rendered separately). */
  frontImageUrl: string;
  sideImageUrl: string;
  /** Subtle non-destructive SVG guide styling descriptor. */
  guideOverlay: {
    shape: BeardShape;
    length: BeardLength;
    neckline: NecklineStyle;
    cheekline: CheeklineStyle;
  };
  feasibilityNote: string;
  checkInPersonItems: string[];
  /** Indicates whether preview came from mock or live provider. */
  source: "mock" | "remote";
}

export type PreviewStatus = "idle" | "loading" | "success" | "error";

export interface BriefTermRow {
  label: string;
  value: string;
  description: string;
}

export interface GeneratedBrief {
  title: string;
  optionTitle: string;
  instructionLines: [string, string, string];
  terms: BriefTermRow[];
  upkeepSummary: string;
  notes: string;
  checkInPersonItems: string[];
  illustrativeLabel: "Illustrative preview";
}

export interface AppState {
  /** Ephemeral in-memory session ID used for server call-cap checks (never persisted). */
  sessionId: string;
  region: RegionCode;
  regionIsManual: boolean;
  consent: ConsentState;
  photos: {
    front: CapturedPhoto | null;
    side: CapturedPhoto | null;
  };
  photosDeletedNotice: boolean;
  preferences: BeardPreferences;
  previewStatus: PreviewStatus;
  previewError: string | null;
  previewProvider: "mock" | "gemini";
  previewCallsUsed: number;
  previewRetriesUsed: number;
  previewQuotaExhausted: boolean;
  /** Key identifying the front photo + visual preferences that generated previewOptions. */
  previewInputKey: string | null;
  /** True when current front photo or visual preferences no longer match previewOptions. */
  previewsStale: boolean;
  previewOptions: PreviewOption[];
  selectedPreviewId: string | null;
}
