export type BeardLength = "stubble" | "short" | "medium" | "long";
export type BeardShape = "boxed" | "rounded" | "full-natural";
export type UpkeepLevel = "0-2" | "5" | "10+";
export type NecklineStyle = "natural" | "defined-low" | "two-finger-above-adams-apple";
export type CheeklineStyle = "natural" | "soft-clean" | "crisp-straight";

export interface TermOption<T extends string> {
  value: T;
  label: string;
  description: string;
  barberCue: string;
}

export const LENGTH_OPTIONS: TermOption<BeardLength>[] = [
  {
    value: "stubble",
    label: "Stubble",
    description: "Very short, even trim close to the jaw (about 2–4 mm).",
    barberCue: "short even stubble (2–4 mm / #1 guard area)",
  },
  {
    value: "short",
    label: "Short",
    description: "Neat, low-bulk coverage with clear edges (about 6–10 mm).",
    barberCue: "short low-bulk beard (6–10 mm / #2–#3 guard area)",
  },
  {
    value: "medium",
    label: "Medium",
    description: "Fuller body along the jaw and chin (about 12–25 mm).",
    barberCue: "medium beard (12–25 mm) blended from sideburns down",
  },
  {
    value: "long",
    label: "Long",
    description: "Extended length with shape kept mainly by scissors (25 mm+).",
    barberCue: "long beard (25 mm+) shaped primarily with scissors",
  },
];

export const SHAPE_OPTIONS: TermOption<BeardShape>[] = [
  {
    value: "boxed",
    label: "Boxed",
    description: "Cleaner vertical sides and a squarer bottom line under the chin.",
    barberCue: "boxed silhouette with straighter sides and a squarer bottom",
  },
  {
    value: "rounded",
    label: "Rounded",
    description: "Softly tapered sides curving evenly around the chin.",
    barberCue: "rounded silhouette with softly tapered sides into a curved chin",
  },
  {
    value: "full-natural",
    label: "Full natural",
    description: "Follows your natural growth outline with minimal heavy shaping.",
    barberCue: "full natural outline following existing growth with light tidying",
  },
];

export const UPKEEP_OPTIONS: TermOption<UpkeepLevel>[] = [
  {
    value: "0-2",
    label: "0–2 min/day",
    description: "Quick brush and go; softer lines that grow out evenly.",
    barberCue: "low daily upkeep (0–2 min/day)",
  },
  {
    value: "5",
    label: "5 min/day",
    description: "Regular comb, occasional edge check around the cheeks and neck.",
    barberCue: "moderate daily upkeep (5 min/day)",
  },
  {
    value: "10+",
    label: "10+ min/day",
    description: "More crispness and structure; suited to regular line maintenance.",
    barberCue: "higher daily upkeep (10+ min/day) with crisp line care",
  },
];

export const NECKLINE_OPTIONS: TermOption<NecklineStyle>[] = [
  {
    value: "two-finger-above-adams-apple",
    label: "Two fingers above Adam's apple",
    description: "Classic balanced curve that stays tidy as your beard grows.",
    barberCue:
      "neckline about two fingers above the Adam's apple, curved up toward the ears",
  },
  {
    value: "defined-low",
    label: "Defined low",
    description: "Sits slightly lower for extra fullness beneath the chin.",
    barberCue: "low defined neckline for fuller support under the chin",
  },
  {
    value: "natural",
    label: "Natural",
    description: "Very light tidy only; no sharp shaved curve underneath.",
    barberCue: "natural neckline with only stray hairs tidied",
  },
];

export const CHEEKLINE_OPTIONS: TermOption<CheeklineStyle>[] = [
  {
    value: "soft-clean",
    label: "Soft clean",
    description: "Removes upper stray hairs while keeping a natural-looking curve.",
    barberCue: "soft cleaned cheek line following natural curve",
  },
  {
    value: "crisp-straight",
    label: "Crisp straight",
    description: "Straighter, sharply edged angle from sideburn toward mustache.",
    barberCue: "crisp straight cheek line edged cleanly",
  },
  {
    value: "natural",
    label: "Natural",
    description: "Keeps your natural cheek height with minimal lining.",
    barberCue: "natural unlined cheek edge",
  },
];

export const CHECK_IN_PERSON_ITEMS: string[] = [
  "Natural beard density across cheeks, jawline, and chin.",
  "Hair growth direction, swirls, and cowlicks around the neck and corners.",
  "Sideburn fade transition into your current haircut.",
  "Exact neckline height when looking straight ahead vs. chin slightly lowered.",
  "Mustache length over the upper lip based on comfort when eating or talking.",
  "Symmetry on both sides under full chair lighting.",
];
