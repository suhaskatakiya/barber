import type { BeardPreferences, CapturedPhoto, PreviewOption } from "@/lib/types";

export interface GeneratePreviewsInput {
  frontPhoto: CapturedPhoto;
  sidePhoto: CapturedPhoto;
  preferences: BeardPreferences;
  /** Used in mock mode to let users and QA verify the error/retry UI. */
  simulateError?: boolean;
}

export interface ImageProvider {
  readonly id: string;
  readonly isMock: boolean;
  generatePreviews(input: GeneratePreviewsInput): Promise<PreviewOption[]>;
}

