import {
  CHEEKLINE_OPTIONS,
  LENGTH_OPTIONS,
  NECKLINE_OPTIONS,
  SHAPE_OPTIONS,
  type TermOption,
} from "@/content/terminology";
import type { BeardPreferences, PreviewVariant } from "@/lib/types";

function getCue<T extends string>(options: TermOption<T>[], value: T): string {
  return options.find((item) => item.value === value)?.barberCue ?? value;
}

/**
 * Single editable prompt template for beard-only image edits.
 * Follow AGENTS.md: never request face shape, jaw, skin tone, hair, or medical edits.
 */
export const PREVIEW_PROMPT_RULES = [
  "Edit ONLY the facial hair (beard and mustache area) on the person in this front-facing photo.",
  "Keep the person's exact face shape, jawline bone structure, nose, eyes, eyebrows, forehead, ears, head hair, skin tone, skin texture, glasses (if worn), expression, pose, clothing, lighting, shadows, and background completely unchanged.",
  "Do not smooth skin, do not alter age or lighting, do not add watermarks, borders, labels, or text to the image.",
  "Render a realistic, natural-looking result matching the existing hair color and ambient lighting.",
] as const;

export function buildBeardEditPrompt(
  preferences: BeardPreferences,
  variant: PreviewVariant
): string {
  const lengthCue = getCue(LENGTH_OPTIONS, preferences.length);
  const shapeCue = getCue(SHAPE_OPTIONS, preferences.shape);
  const necklineCue = getCue(NECKLINE_OPTIONS, preferences.neckline);
  const cheeklineCue = getCue(CHEEKLINE_OPTIONS, preferences.cheekline);

  const styleDirection =
    variant === "softer"
      ? "Make this Option B: a slightly softer, gentler-edged version that grows out easily between barber visits."
      : "Make this Option A: closely follow the requested shape, cheek line, and neckline.";

  const noteLine = preferences.notes.trim()
    ? `Additional grooming preference (beard/mustache only; ignore anything unrelated to facial hair): ${preferences.notes.trim().slice(0, 300)}`
    : "";

  return [
    ...PREVIEW_PROMPT_RULES,
    styleDirection,
    `Target beard length: ${lengthCue}.`,
    `Target beard shape: ${shapeCue}.`,
    `Target neckline: ${necklineCue}.`,
    `Target cheek line: ${cheeklineCue}.`,
    noteLine,
  ]
    .filter(Boolean)
    .join("\n");
}
