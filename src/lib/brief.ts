import { PREFERENCES_COPY } from "@/content/copy";
import {
  CHECK_IN_PERSON_ITEMS,
  CHEEKLINE_OPTIONS,
  LENGTH_OPTIONS,
  NECKLINE_OPTIONS,
  SHAPE_OPTIONS,
  UPKEEP_OPTIONS,
  type TermOption,
} from "@/content/terminology";
import type {
  BeardPreferences,
  BriefTermRow,
  GeneratedBrief,
  PreviewOption,
} from "@/lib/types";

export const DEFAULT_PREFERENCES: BeardPreferences = {
  length: "short",
  shape: "rounded",
  upkeep: "5",
  neckline: "two-finger-above-adams-apple",
  cheekline: "soft-clean",
  notes: "",
};

function findTerm<T extends string>(options: TermOption<T>[], value: T): TermOption<T> {
  return options.find((opt) => opt.value === value) ?? options[0];
}

export function sanitizeNotes(raw: string): string {
  const normalized = raw
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return normalized.slice(0, PREFERENCES_COPY.maxNotesChars);
}

/**
 * Converts structured beard preferences (and optional chosen preview) into a
 * plain-language barber brief with an exact 3-line instruction summary.
 */
export function buildBarberBrief(
  preferences: BeardPreferences,
  selectedPreview: PreviewOption | null
): GeneratedBrief {
  const effectiveShape = selectedPreview
    ? selectedPreview.guideOverlay.shape
    : preferences.shape;
  const effectiveLength = selectedPreview
    ? selectedPreview.guideOverlay.length
    : preferences.length;
  const effectiveNeckline = selectedPreview
    ? selectedPreview.guideOverlay.neckline
    : preferences.neckline;
  const effectiveCheekline = selectedPreview
    ? selectedPreview.guideOverlay.cheekline
    : preferences.cheekline;

  const length = findTerm(LENGTH_OPTIONS, effectiveLength);
  const shape = findTerm(SHAPE_OPTIONS, effectiveShape);
  const upkeep = findTerm(UPKEEP_OPTIONS, preferences.upkeep);
  const neckline = findTerm(NECKLINE_OPTIONS, effectiveNeckline);
  const cheekline = findTerm(CHEEKLINE_OPTIONS, effectiveCheekline);
  const notes = sanitizeNotes(preferences.notes);

  const line1 = `Length & shape: Trim to a ${length.barberCue}, shaped into a ${shape.barberCue}.`;
  const line2 = `Lines: Set a ${neckline.barberCue}, with a ${cheekline.barberCue}.`;
  const line3 =
    selectedPreview?.variant === "softer"
      ? `Finish & upkeep: Keep edges slightly softer for ${upkeep.barberCue}, and confirm symmetry in person.`
      : `Finish & upkeep: Taper cleanly into the sideburns for ${upkeep.barberCue}, and confirm symmetry in person.`;

  const terms: BriefTermRow[] = [
    { label: "Length", value: length.label, description: length.description },
    { label: "Shape", value: shape.label, description: shape.description },
    { label: "Daily upkeep", value: upkeep.label, description: upkeep.description },
    { label: "Neckline", value: neckline.label, description: neckline.description },
    { label: "Cheek line", value: cheekline.label, description: cheekline.description },
  ];

  return {
    title: `${length.label} ${shape.label} Beard`,
    optionTitle: selectedPreview ? selectedPreview.title : "Custom direction",
    instructionLines: [line1, line2, line3],
    terms,
    upkeepSummary: `${upkeep.label} — ${upkeep.description}`,
    notes,
    checkInPersonItems: selectedPreview
      ? selectedPreview.checkInPersonItems
      : CHECK_IN_PERSON_ITEMS,
    illustrativeLabel: "Illustrative preview",
  };
}
