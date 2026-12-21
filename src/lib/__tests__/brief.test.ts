import { describe, expect, it } from "vitest";
import { buildBarberBrief, DEFAULT_PREFERENCES, sanitizeNotes } from "@/lib/brief";
import type { PreviewOption } from "@/lib/types";

describe("brief builder", () => {
  it("builds exactly three plain-language instruction lines", () => {
    const brief = buildBarberBrief(
      {
        ...DEFAULT_PREFERENCES,
        length: "medium",
        shape: "boxed",
        upkeep: "10+",
        neckline: "defined-low",
        cheekline: "crisp-straight",
        notes: "Keep mustache neat over lip.",
      },
      null
    );

    expect(brief.instructionLines).toHaveLength(3);
    expect(brief.instructionLines[0]).toContain("medium beard");
    expect(brief.instructionLines[0]).toContain("boxed silhouette");
    expect(brief.instructionLines[1]).toContain("low defined neckline");
    expect(brief.instructionLines[1]).toContain("crisp straight cheek line");
    expect(brief.instructionLines[2]).toContain("10+ min/day");
    expect(brief.illustrativeLabel).toBe("Illustrative preview");
    expect(brief.checkInPersonItems.length).toBeGreaterThanOrEqual(4);
    expect(brief.notes).toBe("Keep mustache neat over lip.");
  });

  it("caps and sanitizes notes to 300 characters", () => {
    const longNotes = `   line 1\n\n\n\nline 2 ${"a".repeat(350)}   `;
    const cleaned = sanitizeNotes(longNotes);

    expect(cleaned.length).toBe(300);
    expect(cleaned.startsWith("line 1\n\nline 2")).toBe(true);
  });

  it("reflects a selected softer preview option in the final instruction line", () => {
    const preview: PreviewOption = {
      id: "option-b",
      variant: "softer",
      title: "Option B: Short · Full natural (softer edges)",
      summary: "Softer outline",
      illustrativeLabel: "Illustrative preview",
      frontImageUrl: "data:image/jpeg;base64,front",
      sideImageUrl: "data:image/jpeg;base64,side",
      guideOverlay: {
        shape: "full-natural",
        length: "short",
        neckline: "natural",
        cheekline: "natural",
      },
      feasibilityNote: "Practical note.",
      checkInPersonItems: ["Density check"],
      source: "mock",
    };

    const brief = buildBarberBrief(DEFAULT_PREFERENCES, preview);
    expect(brief.optionTitle).toBe(preview.title);
    expect(brief.title).toBe("Short Full natural Beard");
    expect(brief.instructionLines[0]).toContain("full natural outline");
    expect(brief.instructionLines[1]).toContain("natural neckline");
    expect(brief.instructionLines[2]).toContain("slightly softer");
    expect(brief.checkInPersonItems).toEqual(["Density check"]);
  });

  it("never includes attractiveness score wording in generated briefs", () => {
    const brief = buildBarberBrief(DEFAULT_PREFERENCES, null);
    const serialized = JSON.stringify(brief).toLowerCase();

    expect(serialized).not.toMatch(/score|rating|attractive|\/10|best match/);
  });
});
