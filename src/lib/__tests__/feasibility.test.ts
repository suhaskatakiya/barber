import { describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES } from "@/lib/brief";
import { getFeasibilityNote } from "@/lib/feasibility";

describe("feasibility notes", () => {
  it("flags upkeep mismatch for long length with 0-2 min daily upkeep", () => {
    const note = getFeasibilityNote(
      { ...DEFAULT_PREFERENCES, length: "long", upkeep: "0-2" },
      "primary"
    );

    expect(note.toLowerCase()).toContain("more than 2 minutes");
  });

  it("explains boxed stubble limits clearly", () => {
    const note = getFeasibilityNote(
      { ...DEFAULT_PREFERENCES, length: "stubble", shape: "boxed" },
      "primary"
    );

    expect(note.toLowerCase()).toContain("limited boxy structure");
  });

  it("flags crisp straight cheek line with low upkeep", () => {
    const note = getFeasibilityNote(
      { ...DEFAULT_PREFERENCES, cheekline: "crisp-straight", upkeep: "0-2" },
      "primary"
    );

    expect(note.toLowerCase()).toContain("grows back visibly");
  });

  it("describes grow-out balance for softer option", () => {
    const note = getFeasibilityNote(DEFAULT_PREFERENCES, "softer");

    expect(note.toLowerCase()).toContain("gentler transitions");
  });

  it("excludes scores, ratings, and medical advice language", () => {
    const note = getFeasibilityNote(
      {
        length: "medium",
        shape: "boxed",
        upkeep: "5",
        neckline: "defined-low",
        cheekline: "crisp-straight",
        notes: "",
      },
      "primary"
    ).toLowerCase();

    expect(note).not.toMatch(
      /score|rating|attractive|dermatolog|diagnos|prescription|rash|acne/
    );
  });
});
