import {
  CHECK_IN_PERSON_ITEMS,
  LENGTH_OPTIONS,
  SHAPE_OPTIONS,
  type BeardShape,
} from "@/content/terminology";
import { getFeasibilityNote } from "@/lib/feasibility";
import type { PreviewOption } from "@/lib/types";
import type { GeneratePreviewsInput, ImageProvider } from "./types";

function getLabel<T extends string>(
  list: { value: T; label: string }[],
  value: T
): string {
  return list.find((item) => item.value === value)?.label ?? value;
}

function getSofterShape(shape: BeardShape): BeardShape {
  if (shape === "boxed") return "rounded";
  if (shape === "rounded") return "full-natural";
  return "rounded";
}

function getSofterNeckline(
  neckline: GeneratePreviewsInput["preferences"]["neckline"]
): GeneratePreviewsInput["preferences"]["neckline"] {
  if (neckline === "defined-low") return "two-finger-above-adams-apple";
  return "natural";
}

function getSofterCheekline(
  cheekline: GeneratePreviewsInput["preferences"]["cheekline"]
): GeneratePreviewsInput["preferences"]["cheekline"] {
  if (cheekline === "crisp-straight") return "soft-clean";
  return "natural";
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * In-memory mock provider.
 * Preserves user photos completely untouched (no face shape or skin tone edits)
 * and pairs them with non-destructive beard-outline guide metadata.
 */
export const mockImageProvider: ImageProvider = {
  id: "mock",
  isMock: true,

  async generatePreviews(input: GeneratePreviewsInput): Promise<PreviewOption[]> {
    const { frontPhoto, sidePhoto, preferences, simulateError } = input;

    // Brief realistic pause so loading state is observable and accessible.
    await wait(550);

    if (simulateError) {
      throw new Error("Mock provider simulated a temporary generation interruption.");
    }

    const lengthLabel = getLabel(LENGTH_OPTIONS, preferences.length);
    const primaryShapeLabel = getLabel(SHAPE_OPTIONS, preferences.shape);
    const softerShape = getSofterShape(preferences.shape);
    const softerShapeLabel = getLabel(SHAPE_OPTIONS, softerShape);

    const primaryOption: PreviewOption = {
      id: "option-a",
      variant: "primary",
      title: `Option A: ${lengthLabel} · ${primaryShapeLabel}`,
      summary: "Follows your selected shape, cheek line, and neckline closely.",
      illustrativeLabel: "Illustrative preview",
      frontImageUrl: frontPhoto.dataUrl,
      sideImageUrl: sidePhoto.dataUrl,
      guideOverlay: {
        shape: preferences.shape,
        length: preferences.length,
        neckline: preferences.neckline,
        cheekline: preferences.cheekline,
      },
      feasibilityNote: getFeasibilityNote(preferences, "primary"),
      checkInPersonItems: CHECK_IN_PERSON_ITEMS,
      source: "mock",
    };

    const softerPrefs = {
      ...preferences,
      shape: softerShape,
      neckline: getSofterNeckline(preferences.neckline),
      cheekline: getSofterCheekline(preferences.cheekline),
    };

    const softerOption: PreviewOption = {
      id: "option-b",
      variant: "softer",
      title: `Option B: ${lengthLabel} · ${softerShapeLabel} (softer edges)`,
      summary:
        "Same length with slightly softer lines for easier grow-out between trims.",
      illustrativeLabel: "Illustrative preview",
      frontImageUrl: frontPhoto.dataUrl,
      sideImageUrl: sidePhoto.dataUrl,
      guideOverlay: {
        shape: softerPrefs.shape,
        length: softerPrefs.length,
        neckline: softerPrefs.neckline,
        cheekline: softerPrefs.cheekline,
      },
      feasibilityNote: getFeasibilityNote(softerPrefs, "softer"),
      checkInPersonItems: CHECK_IN_PERSON_ITEMS,
      source: "mock",
    };

    return [primaryOption, softerOption];
  },
};
