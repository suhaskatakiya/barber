import { describe, expect, it } from "vitest";
import {
  canRetryVariant,
  createInitialSlots,
  deriveOverallPreviewStatus,
  getAvailableOptions,
  getFailedVariants,
  isRetryLimitHit,
  setSlotError,
  setSlotLoading,
  setSlotSuccess,
} from "@/lib/previewFlow";
import type { PreviewOption } from "@/lib/types";

function makeOption(variant: "primary" | "softer"): PreviewOption {
  return {
    id: variant === "primary" ? "option-a" : "option-b",
    variant,
    title:
      variant === "primary"
        ? "Option A: Short · Rounded"
        : "Option B: Short · Full natural (softer edges)",
    summary: "Illustrative direction",
    illustrativeLabel: "Illustrative preview",
    frontImageUrl: "data:image/jpeg;base64,edited",
    sideImageUrl: "data:image/jpeg;base64,side",
    guideOverlay: {
      shape: variant === "primary" ? "rounded" : "full-natural",
      length: "short",
      neckline: "two-finger-above-adams-apple",
      cheekline: "soft-clean",
    },
    feasibilityNote: "Practical cut.",
    checkInPersonItems: ["Density"],
    source: "remote",
  };
}

describe("preview slot flow and single-retry coordination", () => {
  it("orders both successful options and derives success status", () => {
    let slots = createInitialSlots("loading");
    slots = setSlotSuccess(slots, "softer", makeOption("softer"));
    slots = setSlotSuccess(slots, "primary", makeOption("primary"));

    expect(deriveOverallPreviewStatus(slots)).toBe("success");
    expect(getFailedVariants(slots)).toEqual([]);
    expect(getAvailableOptions(slots).map((opt) => opt.id)).toEqual([
      "option-a",
      "option-b",
    ]);
  });

  it("preserves a successful preview when the other fails (partial success)", () => {
    let slots = createInitialSlots("loading");
    slots = setSlotSuccess(slots, "primary", makeOption("primary"));
    slots = setSlotError(slots, "softer", "Timed out after 30 seconds.", "timeout");

    expect(deriveOverallPreviewStatus(slots)).toBe("success");
    expect(getAvailableOptions(slots).map((opt) => opt.id)).toEqual(["option-a"]);
    expect(getFailedVariants(slots)).toEqual(["softer"]);

    expect(
      canRetryVariant(slots, "primary", {
        provider: "gemini",
        retriesUsed: 0,
        retryInFlight: false,
      })
    ).toBe(false);
    expect(
      canRetryVariant(slots, "softer", {
        provider: "gemini",
        retriesUsed: 0,
        retryInFlight: false,
      })
    ).toBe(true);
  });

  it("allows retrying only one failed option at a time and locks all retries while in flight", () => {
    let slots = createInitialSlots("loading");
    slots = setSlotError(slots, "primary", "Provider error.", "provider_error");
    slots = setSlotError(slots, "softer", "Provider error.", "provider_error");

    expect(deriveOverallPreviewStatus(slots)).toBe("error");
    expect(getFailedVariants(slots)).toEqual(["primary", "softer"]);

    // Before retry starts, either failed option may be chosen.
    expect(
      canRetryVariant(slots, "primary", {
        provider: "gemini",
        retriesUsed: 0,
        retryInFlight: false,
      })
    ).toBe(true);
    expect(
      canRetryVariant(slots, "softer", {
        provider: "gemini",
        retriesUsed: 0,
        retryInFlight: false,
      })
    ).toBe(true);

    // Once Option A retry is in flight, both Option A and Option B are locked.
    slots = setSlotLoading(slots, "primary");
    expect(
      canRetryVariant(slots, "primary", {
        provider: "gemini",
        retriesUsed: 0,
        retryInFlight: true,
      })
    ).toBe(false);
    expect(
      canRetryVariant(slots, "softer", {
        provider: "gemini",
        retriesUsed: 0,
        retryInFlight: true,
      })
    ).toBe(false);

    // After the single allowed retry completes (retriesUsed = 1), Option B cannot be retried.
    slots = setSlotSuccess(slots, "primary", makeOption("primary"));
    expect(getAvailableOptions(slots).map((opt) => opt.id)).toEqual(["option-a"]);
    expect(isRetryLimitHit({ provider: "gemini", retriesUsed: 1, slots })).toBe(true);
    expect(
      canRetryVariant(slots, "softer", {
        provider: "gemini",
        retriesUsed: 1,
        retryInFlight: false,
      })
    ).toBe(false);
  });

  it("locks retries in live mode when a cap error code is returned", () => {
    let slots = createInitialSlots("loading");
    slots = setSlotError(
      slots,
      "primary",
      "Retry limit reached for this session. Please try again later.",
      "retry_cap_exceeded"
    );
    slots = setSlotError(slots, "softer", "Timeout.", "timeout");

    expect(isRetryLimitHit({ provider: "gemini", retriesUsed: 0, slots })).toBe(true);
    expect(
      canRetryVariant(slots, "softer", {
        provider: "gemini",
        retriesUsed: 0,
        retryInFlight: false,
      })
    ).toBe(false);
  });

  it("preserves mock-mode retry availability while keeping failed slots distinct", () => {
    let slots = createInitialSlots("loading");
    slots = setSlotError(slots, "primary", "Simulated error.", "provider_error");
    slots = setSlotError(slots, "softer", "Simulated error.", "provider_error");

    expect(isRetryLimitHit({ provider: "mock", retriesUsed: 1, slots })).toBe(false);
    expect(
      canRetryVariant(slots, "primary", {
        provider: "mock",
        retriesUsed: 1,
        retryInFlight: false,
      })
    ).toBe(true);
    // In-flight lock still prevents duplicate clicks even in mock mode.
    expect(
      canRetryVariant(slots, "primary", {
        provider: "mock",
        retriesUsed: 0,
        retryInFlight: true,
      })
    ).toBe(false);
  });

  it("never exposes scoring or rating words in preserved option error slots", () => {
    let slots = createInitialSlots("loading");
    slots = setSlotError(
      slots,
      "primary",
      "Preview generation timed out after 30 seconds. Please try again.",
      "timeout"
    );
    slots = setSlotSuccess(slots, "softer", makeOption("softer"));

    const serialized = JSON.stringify(slots).toLowerCase();
    expect(serialized).not.toMatch(/score|rating|attractive|best match|\/10/);
  });
});
