import { describe, expect, it } from "vitest";
import { computePreviewInputKey, isRegularAllowanceExhausted } from "@/lib/previewFlow";
import { appReducer, createInitialState } from "@/lib/store";
import type { CapturedPhoto, PreviewOption } from "@/lib/types";

function makePhoto(angle: "front" | "side", tag: string): CapturedPhoto {
  return {
    angle,
    dataUrl: `data:image/jpeg;base64,${Buffer.from(tag).toString("base64")}`,
    width: 600,
    height: 800,
    exifStripped: true,
    capturedAt: `2026-12-23T10:00:00.${tag}Z`,
  };
}

function makePreviewOption(
  variant: "primary" | "softer",
  frontUrl: string,
  sideUrl: string
): PreviewOption {
  return {
    id: variant === "primary" ? "option-a" : "option-b",
    variant,
    title:
      variant === "primary"
        ? "Option A: Short · Rounded"
        : "Option B: Short · Full natural (softer edges)",
    summary: "Illustrative preview",
    illustrativeLabel: "Illustrative preview",
    frontImageUrl: frontUrl,
    sideImageUrl: sideUrl,
    guideOverlay: {
      shape: variant === "primary" ? "rounded" : "full-natural",
      length: "short",
      neckline: "two-finger-above-adams-apple",
      cheekline: "soft-clean",
    },
    feasibilityNote: "Initial note.",
    checkInPersonItems: ["Density"],
    source: "remote",
  };
}

function seedGeneratedState() {
  const front1 = makePhoto("front", "001");
  const side1 = makePhoto("side", "101");
  let state = createInitialState();
  state = appReducer(state, {
    type: "SET_CONSENT",
    patch: { isAdult18Plus: true, briefOnlyConsent: true },
  });
  state = appReducer(state, { type: "SET_PHOTO", angle: "front", photo: front1 });
  state = appReducer(state, { type: "SET_PHOTO", angle: "side", photo: side1 });

  const inputKey = computePreviewInputKey(front1, state.preferences);
  state = appReducer(state, {
    type: "SET_PREVIEWS_SUCCESS",
    provider: "gemini",
    inputKey,
    callsUsed: 2,
    retriesUsed: 0,
    options: [
      makePreviewOption("primary", front1.dataUrl, side1.dataUrl),
      makePreviewOption("softer", front1.dataUrl, side1.dataUrl),
    ],
  });

  return { state, front1, side1, inputKey };
}

describe("store edit consistency and session quota preservation", () => {
  it("preserves valid previews and updates side reference locally when only the 45° photo changes", () => {
    const { state } = seedGeneratedState();
    const side2 = makePhoto("side", "202");

    const next = appReducer(state, { type: "SET_PHOTO", angle: "side", photo: side2 });

    expect(next.previewsStale).toBe(false);
    expect(next.previewStatus).toBe("success");
    expect(next.previewOptions).toHaveLength(2);
    expect(next.previewOptions[0].sideImageUrl).toBe(side2.dataUrl);
    expect(next.previewOptions[1].sideImageUrl).toBe(side2.dataUrl);
    expect(next.sessionId).toBe(state.sessionId);
    expect(next.previewCallsUsed).toBe(2);
  });

  it("marks previews stale when replacing the front photo while preserving sessionId and counters", () => {
    const { state } = seedGeneratedState();
    const front2 = makePhoto("front", "002");

    const next = appReducer(state, { type: "SET_PHOTO", angle: "front", photo: front2 });

    expect(next.previewsStale).toBe(true);
    expect(next.previewStatus).toBe("idle");
    expect(next.sessionId).toBe(state.sessionId);
    expect(next.previewCallsUsed).toBe(2);
    expect(next.previewRetriesUsed).toBe(0);
    expect(next.previewProvider).toBe("gemini");
  });

  it("marks previews stale on visual preference edits and restores validity if reverted", () => {
    const { state } = seedGeneratedState();
    const originalLength = state.preferences.length;

    const changed = appReducer(state, {
      type: "SET_PREFERENCES",
      patch: { length: "long" },
    });

    expect(changed.previewsStale).toBe(true);
    expect(changed.previewStatus).toBe("idle");
    expect(changed.sessionId).toBe(state.sessionId);
    expect(changed.previewCallsUsed).toBe(2);

    const reverted = appReducer(changed, {
      type: "SET_PREFERENCES",
      patch: { length: originalLength },
    });

    expect(reverted.previewsStale).toBe(false);
    expect(reverted.previewStatus).toBe("success");
    expect(reverted.previewOptions).toHaveLength(2);
  });

  it("keeps previews valid on no-op and upkeep-only edits while refreshing feasibility notes", () => {
    const { state } = seedGeneratedState();

    const sameEdit = appReducer(state, {
      type: "SET_PREFERENCES",
      patch: { length: state.preferences.length },
    });
    expect(sameEdit.previewsStale).toBe(false);
    expect(sameEdit.previewStatus).toBe("success");

    const upkeepEdit = appReducer(state, {
      type: "SET_PREFERENCES",
      patch: { upkeep: "0-2" },
    });
    expect(upkeepEdit.previewsStale).toBe(false);
    expect(upkeepEdit.previewStatus).toBe("success");
    expect(upkeepEdit.previewOptions[0].feasibilityNote).not.toBe("Initial note.");
    expect(upkeepEdit.previewCallsUsed).toBe(2);
  });

  it("preserves sessionId, retriesUsed, and quota flags when editing after a failed generation", () => {
    const front1 = makePhoto("front", "003");
    let state = createInitialState();
    state = appReducer(state, { type: "SET_PHOTO", angle: "front", photo: front1 });
    const inputKey = computePreviewInputKey(front1, state.preferences);

    state = appReducer(state, {
      type: "SET_PREVIEWS_ERROR",
      message: "Session limit reached.",
      provider: "gemini",
      inputKey,
      callsUsed: 3,
      retriesUsed: 1,
      quotaExhausted: true,
    });

    const edited = appReducer(state, {
      type: "SET_PREFERENCES",
      patch: { shape: "boxed" },
    });

    expect(edited.previewsStale).toBe(true);
    expect(edited.sessionId).toBe(state.sessionId);
    expect(edited.previewCallsUsed).toBe(3);
    expect(edited.previewRetriesUsed).toBe(1);
    expect(edited.previewQuotaExhausted).toBe(true);
  });

  it("never resets sessionId or quota counters on DELETE_PHOTOS or RESET_ALL", () => {
    const { state } = seedGeneratedState();
    const withRetry = appReducer(state, {
      type: "SET_PREVIEWS_ERROR",
      message: "Limit reached.",
      provider: "gemini",
      callsUsed: 3,
      retriesUsed: 1,
      quotaExhausted: true,
    });

    const afterDelete = appReducer(withRetry, { type: "DELETE_PHOTOS" });
    expect(afterDelete.photos.front).toBeNull();
    expect(afterDelete.photos.side).toBeNull();
    expect(afterDelete.previewOptions).toEqual([]);
    expect(afterDelete.previewsStale).toBe(false);
    expect(afterDelete.sessionId).toBe(state.sessionId);
    expect(afterDelete.previewCallsUsed).toBe(3);
    expect(afterDelete.previewRetriesUsed).toBe(1);
    expect(afterDelete.previewQuotaExhausted).toBe(true);

    const afterReset = appReducer(afterDelete, { type: "RESET_ALL" });
    expect(afterReset.consent.isAdult18Plus).toBe(false);
    expect(afterReset.photos.front).toBeNull();
    expect(afterReset.previewOptions).toEqual([]);
    expect(afterReset.sessionId).toBe(state.sessionId);
    expect(afterReset.previewCallsUsed).toBe(3);
    expect(afterReset.previewRetriesUsed).toBe(1);
    expect(afterReset.previewQuotaExhausted).toBe(true);
  });

  it("computes regular allowance exhaustion accurately for gemini vs mock", () => {
    expect(
      isRegularAllowanceExhausted({
        provider: "mock",
        callsUsed: 5,
        retriesUsed: 1,
        quotaExhausted: true,
      })
    ).toBe(false);

    expect(
      isRegularAllowanceExhausted({
        provider: "gemini",
        callsUsed: 1,
        retriesUsed: 0,
        quotaExhausted: false,
      })
    ).toBe(false);

    expect(
      isRegularAllowanceExhausted({
        provider: "gemini",
        callsUsed: 2,
        retriesUsed: 0,
        quotaExhausted: false,
      })
    ).toBe(true);

    expect(
      isRegularAllowanceExhausted({
        provider: "gemini",
        callsUsed: 0,
        retriesUsed: 0,
        quotaExhausted: true,
      })
    ).toBe(true);
  });
});
