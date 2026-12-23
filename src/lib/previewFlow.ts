import { getFeasibilityNote } from "@/lib/feasibility";
import { MAX_SESSION_REGULAR_CALLS } from "@/lib/previewGuards";
import type {
  BeardPreferences,
  CapturedPhoto,
  PreviewOption,
  PreviewStatus,
  PreviewVariant,
} from "@/lib/types";

export const PREVIEW_VARIANTS: readonly PreviewVariant[] = ["primary", "softer"];

export interface PreviewSlotState {
  variant: PreviewVariant;
  status: PreviewStatus;
  option: PreviewOption | null;
  error: string | null;
  errorCode: string | null;
}

export type PreviewSlotsState = Record<PreviewVariant, PreviewSlotState>;

const CAP_ERROR_CODES = new Set([
  "retry_cap_exceeded",
  "session_cap_exceeded",
  "daily_cap_exceeded",
]);

const REGULAR_CAP_ERROR_CODES = new Set(["session_cap_exceeded", "daily_cap_exceeded"]);

export function getVariantLabel(variant: PreviewVariant): string {
  return variant === "primary" ? "Option A" : "Option B";
}

/**
 * Deterministic key covering only the inputs sent to the preview generator:
 * the front photo identity and visual beard preferences (excluding the local
 * 45° reference photo and upkeep-only text metadata).
 */
export function computePreviewInputKey(
  frontPhoto: CapturedPhoto | null,
  preferences: BeardPreferences
): string | null {
  if (!frontPhoto) {
    return null;
  }

  const headSample = frontPhoto.dataUrl.slice(0, 64);
  const tailSample = frontPhoto.dataUrl.slice(-64);
  const frontId = `${frontPhoto.capturedAt}:${frontPhoto.width}x${frontPhoto.height}:${frontPhoto.dataUrl.length}:${headSample}:${tailSample}`;
  const notesNormalized = preferences.notes.trim().slice(0, 300);

  return JSON.stringify([
    frontId,
    preferences.length,
    preferences.shape,
    preferences.neckline,
    preferences.cheekline,
    notesNormalized,
  ]);
}

/**
 * Refreshes upkeep-dependent feasibility notes on existing valid previews
 * without invalidating images or making an API call.
 */
export function refreshOptionsFeasibility(
  options: PreviewOption[],
  preferences: BeardPreferences
): PreviewOption[] {
  return options.map((option) => ({
    ...option,
    feasibilityNote: getFeasibilityNote(
      {
        ...preferences,
        shape: option.guideOverlay.shape,
        length: option.guideOverlay.length,
        neckline: option.guideOverlay.neckline,
        cheekline: option.guideOverlay.cheekline,
      },
      option.variant
    ),
  }));
}

export function getRegularCallsUsed(callsUsed: number, retriesUsed: number): number {
  return Math.max(0, callsUsed - retriesUsed);
}

export function isRegularCapErrorCode(code: string | null | undefined): boolean {
  return Boolean(code && REGULAR_CAP_ERROR_CODES.has(code));
}

export function isRegularAllowanceExhausted(params: {
  provider: "mock" | "gemini";
  callsUsed: number;
  retriesUsed: number;
  quotaExhausted: boolean;
}): boolean {
  if (params.provider === "mock") {
    return false;
  }
  if (params.quotaExhausted) {
    return true;
  }
  return (
    getRegularCallsUsed(params.callsUsed, params.retriesUsed) >= MAX_SESSION_REGULAR_CALLS
  );
}

export function createInitialSlots(status: PreviewStatus = "idle"): PreviewSlotsState {
  return {
    primary: {
      variant: "primary",
      status,
      option: null,
      error: null,
      errorCode: null,
    },
    softer: {
      variant: "softer",
      status,
      option: null,
      error: null,
      errorCode: null,
    },
  };
}

export function createSlotsFromOptions(options: PreviewOption[]): PreviewSlotsState {
  const slots = createInitialSlots("idle");
  for (const option of options) {
    slots[option.variant] = {
      variant: option.variant,
      status: "success",
      option,
      error: null,
      errorCode: null,
    };
  }
  return slots;
}

export function setSlotLoading(
  slots: PreviewSlotsState,
  variant: PreviewVariant
): PreviewSlotsState {
  return {
    ...slots,
    [variant]: {
      ...slots[variant],
      status: "loading",
      error: null,
      errorCode: null,
    },
  };
}

export function setSlotSuccess(
  slots: PreviewSlotsState,
  variant: PreviewVariant,
  option: PreviewOption
): PreviewSlotsState {
  return {
    ...slots,
    [variant]: {
      variant,
      status: "success",
      option,
      error: null,
      errorCode: null,
    },
  };
}

export function setSlotError(
  slots: PreviewSlotsState,
  variant: PreviewVariant,
  error: string,
  errorCode: string | null = null
): PreviewSlotsState {
  return {
    ...slots,
    [variant]: {
      variant,
      status: "error",
      // Preserve any previously succeeded option if it already exists.
      option: slots[variant].option,
      error,
      errorCode,
    },
  };
}

export function getAvailableOptions(slots: PreviewSlotsState): PreviewOption[] {
  const ordered: PreviewOption[] = [];
  for (const variant of PREVIEW_VARIANTS) {
    const slot = slots[variant];
    if (slot.status === "success" && slot.option) {
      ordered.push(slot.option);
    }
  }
  return ordered;
}

export function getFailedVariants(slots: PreviewSlotsState): PreviewVariant[] {
  return PREVIEW_VARIANTS.filter((variant) => slots[variant].status === "error");
}

export function isCapErrorCode(code: string | null | undefined): boolean {
  return Boolean(code && CAP_ERROR_CODES.has(code));
}

export function isRetryLimitHit(params: {
  provider: "mock" | "gemini";
  retriesUsed: number;
  slots: PreviewSlotsState;
  quotaExhausted?: boolean;
}): boolean {
  if (params.provider === "mock") {
    return false;
  }
  if (params.quotaExhausted) {
    return true;
  }
  if (params.retriesUsed >= 1) {
    return true;
  }
  return PREVIEW_VARIANTS.some((variant) =>
    isCapErrorCode(params.slots[variant].errorCode)
  );
}

/**
 * Allows retrying only one failed preview slot at a time, blocking all retry
 * actions while a retry is in flight or after the session retry cap is reached.
 */
export function canRetryVariant(
  slots: PreviewSlotsState,
  variant: PreviewVariant,
  params: {
    provider: "mock" | "gemini";
    retriesUsed: number;
    retryInFlight: boolean;
    quotaExhausted?: boolean;
  }
): boolean {
  if (params.retryInFlight) {
    return false;
  }
  if (slots[variant].status !== "error") {
    return false;
  }
  return !isRetryLimitHit({
    provider: params.provider,
    retriesUsed: params.retriesUsed,
    slots,
    quotaExhausted: params.quotaExhausted,
  });
}

export function deriveOverallPreviewStatus(slots: PreviewSlotsState): PreviewStatus {
  const statuses = PREVIEW_VARIANTS.map((variant) => slots[variant].status);

  if (statuses.some((status) => status === "loading")) {
    return "loading";
  }
  if (statuses.some((status) => status === "success")) {
    return "success";
  }
  if (statuses.some((status) => status === "error")) {
    return "error";
  }
  return "idle";
}
