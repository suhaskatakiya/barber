import type { BeardPreferences, PreviewVariant } from "@/lib/types";

/**
 * Deterministic, neutral feasibility notes tied to beard preferences.
 * Follows project rules: no attractiveness scores, no ratings, no skin/medical advice.
 */
export function getFeasibilityNote(
  preferences: BeardPreferences,
  variant: PreviewVariant
): string {
  const parts: string[] = [];

  if (preferences.length === "long" && preferences.upkeep === "0-2") {
    parts.push(
      "Longer length usually needs more than 2 minutes a day to keep from flaring out; ask your barber to take extra bulk off the sides."
    );
  } else if (preferences.length === "long") {
    parts.push(
      "Long length takes patience between trims and benefits from light scissor shaping rather than heavy guard work."
    );
  } else if (preferences.length === "medium" && preferences.shape === "boxed") {
    parts.push(
      "A boxed medium shape holds best when sideburn and jaw density are even; your barber can soften corners if sides grow lighter."
    );
  } else if (preferences.length === "stubble" && preferences.shape === "boxed") {
    parts.push(
      "Very short stubble shows limited boxy structure — clarity will come mostly from clean cheek and neckline edges."
    );
  } else {
    parts.push(
      "This length and shape combination is practical to outline with a single clipper-and-scissor session."
    );
  }

  if (preferences.cheekline === "crisp-straight" && preferences.upkeep === "0-2") {
    parts.push(
      "A crisp straight cheek line grows back visibly within a few days; if you prefer 0–2 min upkeep, a soft natural line ages more evenly."
    );
  } else if (
    preferences.neckline === "two-finger-above-adams-apple" &&
    variant === "primary"
  ) {
    parts.push(
      "Ask your barber to check the neckline curve with your head level so it does not ride too high when you look straight ahead."
    );
  } else if (variant === "softer") {
    parts.push(
      "This softer variation keeps slightly gentler transitions so the outline stays balanced as it grows out between visits."
    );
  } else {
    parts.push(
      "Bring a photo of a recent day you liked how your beard sat so your barber can match natural growth patterns."
    );
  }

  return parts.join(" ");
}

