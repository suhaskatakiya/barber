import type { BeardPreferences, PreviewVariant } from "@/lib/types";
import {
  CHECK_IN_PERSON_ITEMS,
  CHEEKLINE_OPTIONS,
  LENGTH_OPTIONS,
  NECKLINE_OPTIONS,
  SHAPE_OPTIONS,
  UPKEEP_OPTIONS,
  type BeardShape,
} from "@/content/terminology";
import { getFeasibilityNote } from "@/lib/feasibility";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB decoded binary cap
export const MAX_IMAGE_DIMENSION = 1024;
export const MAX_SESSION_REGULAR_CALLS = 2;
export const MAX_SESSION_RETRIES = 1;
export const HARD_MAX_SESSION_CALLS = MAX_SESSION_REGULAR_CALLS + MAX_SESSION_RETRIES; // 3
export const DEFAULT_DAILY_CAP = 20;
export const DEFAULT_TIMEOUT_MS = 30_000;

export type PreviewErrorCode =
  | "invalid_request"
  | "invalid_image_type"
  | "image_too_large"
  | "image_dimensions_exceeded"
  | "consent_required"
  | "session_cap_exceeded"
  | "retry_cap_exceeded"
  | "daily_cap_exceeded"
  | "timeout"
  | "blocked"
  | "empty_result"
  | "provider_error";

export class PreviewProviderError extends Error {
  readonly code: PreviewErrorCode;
  readonly httpStatus: number;

  constructor(code: PreviewErrorCode, message: string, httpStatus = 502) {
    super(message);
    this.name = "PreviewProviderError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface ParsedDataUrl {
  mimeType: AllowedImageMimeType;
  base64: string;
  byteLength: number;
}

export function parseAndValidateImageDataUrl(
  dataUrl: string
): { ok: true; value: ParsedDataUrl } | { ok: false; error: PreviewProviderError } {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_image_type",
        "Please upload a JPEG, PNG, or WebP photo.",
        400
      ),
    };
  }

  const commaIndex = dataUrl.indexOf(",");
  if (commaIndex === -1) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_image_type",
        "Photo data could not be read. Please choose another image.",
        400
      ),
    };
  }

  const header = dataUrl.slice(5, commaIndex).toLowerCase();
  const base64 = dataUrl.slice(commaIndex + 1).replace(/\s+/g, "");

  const match = header.match(/^([a-z0-9/+.-]+);base64$/);
  const mimeType = match?.[1] as AllowedImageMimeType | undefined;

  if (!mimeType || !ALLOWED_IMAGE_MIME_TYPES.includes(mimeType)) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_image_type",
        "Only JPEG, PNG, and WebP photos are supported.",
        400
      ),
    };
  }

  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_image_type",
        "Photo encoding is invalid. Please re-select your photo.",
        400
      ),
    };
  }

  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const byteLength = Math.floor((base64.length * 3) / 4) - padding;

  if (byteLength <= 0) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_image_type",
        "Photo appears to be empty. Please choose another image.",
        400
      ),
    };
  }

  if (byteLength > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "image_too_large",
        "Photo is too large to send. Please try a smaller image (under 4 MB).",
        413
      ),
    };
  }

  return { ok: true, value: { mimeType, base64, byteLength } };
}

export interface ValidatedPreviewRequest {
  sessionId: string;
  optionVariant: PreviewVariant;
  isRetry: boolean;
  frontImage: ParsedDataUrl;
  frontDataUrl: string;
  width?: number;
  height?: number;
  preferences: BeardPreferences;
}

function isOneOf<T extends string>(list: { value: T }[], value: unknown): value is T {
  return typeof value === "string" && list.some((item) => item.value === value);
}

export function validatePreviewRequest(
  raw: unknown
):
  | { ok: true; value: ValidatedPreviewRequest }
  | { ok: false; error: PreviewProviderError } {
  if (!raw || typeof raw !== "object") {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_request",
        "Invalid preview request payload.",
        400
      ),
    };
  }

  const body = raw as Record<string, unknown>;

  // 1. Consent gate (18+ and brief-only consent are mandatory before any provider call)
  const consent = body.consent as Record<string, unknown> | undefined;
  if (!consent || consent.isAdult18Plus !== true || consent.briefOnlyConsent !== true) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "consent_required",
        "Please confirm you are 18+ and accept the brief-only photo consent first.",
        403
      ),
    };
  }

  // 2. Session ID validation
  const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  if (!sessionId || sessionId.length > 128 || !/^[A-Za-z0-9_-]+$/.test(sessionId)) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_request",
        "Missing or invalid session identifier.",
        400
      ),
    };
  }

  // 3. Variant & retry flags
  const optionVariant = body.optionVariant;
  if (optionVariant !== "primary" && optionVariant !== "softer") {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_request",
        "Preview option must be 'primary' or 'softer'.",
        400
      ),
    };
  }

  const isRetry = body.isRetry === true;

  // 4. Front photo validation (45° side photo is never sent to the provider)
  const frontPhoto = body.frontPhoto as Record<string, unknown> | undefined;
  if (!frontPhoto || typeof frontPhoto.dataUrl !== "string") {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_request",
        "A front-facing photo is required.",
        400
      ),
    };
  }

  const parsedImage = parseAndValidateImageDataUrl(frontPhoto.dataUrl);
  if (!parsedImage.ok) {
    return parsedImage;
  }

  const width = typeof frontPhoto.width === "number" ? frontPhoto.width : undefined;
  const height = typeof frontPhoto.height === "number" ? frontPhoto.height : undefined;

  if (
    (width !== undefined && (width <= 0 || width > MAX_IMAGE_DIMENSION)) ||
    (height !== undefined && (height <= 0 || height > MAX_IMAGE_DIMENSION))
  ) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "image_dimensions_exceeded",
        `Photo must be resized to at most ${MAX_IMAGE_DIMENSION}px on the longest side before sending.`,
        400
      ),
    };
  }

  // 5. Preferences validation
  const prefs = body.preferences as Record<string, unknown> | undefined;
  if (
    !prefs ||
    !isOneOf(LENGTH_OPTIONS, prefs.length) ||
    !isOneOf(SHAPE_OPTIONS, prefs.shape) ||
    !isOneOf(UPKEEP_OPTIONS, prefs.upkeep) ||
    !isOneOf(NECKLINE_OPTIONS, prefs.neckline) ||
    !isOneOf(CHEEKLINE_OPTIONS, prefs.cheekline)
  ) {
    return {
      ok: false,
      error: new PreviewProviderError(
        "invalid_request",
        "Please select valid beard preferences before requesting previews.",
        400
      ),
    };
  }

  const notes = typeof prefs.notes === "string" ? prefs.notes.trim().slice(0, 300) : "";

  return {
    ok: true,
    value: {
      sessionId,
      optionVariant,
      isRetry,
      frontImage: parsedImage.value,
      frontDataUrl: frontPhoto.dataUrl,
      width,
      height,
      preferences: {
        length: prefs.length,
        shape: prefs.shape,
        upkeep: prefs.upkeep,
        neckline: prefs.neckline,
        cheekline: prefs.cheekline,
        notes,
      },
    },
  };
}

export function getSofterShape(shape: BeardShape): BeardShape {
  if (shape === "boxed") return "rounded";
  if (shape === "rounded") return "full-natural";
  return "rounded";
}

export function deriveOptionPreferences(
  preferences: BeardPreferences,
  variant: PreviewVariant
): BeardPreferences {
  if (variant === "primary") {
    return preferences;
  }

  return {
    ...preferences,
    shape: getSofterShape(preferences.shape),
    neckline:
      preferences.neckline === "defined-low" ? "two-finger-above-adams-apple" : "natural",
    cheekline: preferences.cheekline === "crisp-straight" ? "soft-clean" : "natural",
  };
}

export function buildOptionMeta(preferences: BeardPreferences, variant: PreviewVariant) {
  const effectivePrefs = deriveOptionPreferences(preferences, variant);
  const lengthLabel =
    LENGTH_OPTIONS.find((item) => item.value === effectivePrefs.length)?.label ??
    effectivePrefs.length;
  const shapeLabel =
    SHAPE_OPTIONS.find((item) => item.value === effectivePrefs.shape)?.label ??
    effectivePrefs.shape;

  return {
    id: variant === "primary" ? "option-a" : "option-b",
    title:
      variant === "primary"
        ? `Option A: ${lengthLabel} · ${shapeLabel}`
        : `Option B: ${lengthLabel} · ${shapeLabel} (softer edges)`,
    summary:
      variant === "primary"
        ? "Follows your selected shape, cheek line, and neckline closely."
        : "Same length with slightly softer lines for easier grow-out between trims.",
    effectivePrefs,
    feasibilityNote: getFeasibilityNote(effectivePrefs, variant),
    checkInPersonItems: CHECK_IN_PERSON_ITEMS,
  };
}

export function getDailyCapFromEnv(
  env: Record<string, string | undefined> = process.env
): number {
  const raw = env.PREVIEW_DAILY_CAP;
  if (!raw) return DEFAULT_DAILY_CAP;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_DAILY_CAP;
  return parsed;
}

export function getTimeoutFromEnv(
  env: Record<string, string | undefined> = process.env
): number {
  const raw = env.PREVIEW_TIMEOUT_MS;
  if (!raw) return DEFAULT_TIMEOUT_MS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1000) return DEFAULT_TIMEOUT_MS;
  return Math.min(parsed, DEFAULT_TIMEOUT_MS);
}

interface SessionUsage {
  totalCalls: number;
  retriesUsed: number;
  lastSeenAt: number;
}

export interface UsageSnapshot {
  sessionCallsUsed: number;
  maxSessionCalls: number;
  retriesUsed: number;
  retriesRemaining: number;
  dailyCallsUsed: number;
  dailyCap: number;
}

const MAX_TRACKED_SESSIONS = 1000;

export class PreviewGuardStore {
  private dailyCounts = new Map<string, number>();
  private sessions = new Map<string, SessionUsage>();

  private getTodayKey(now = new Date()): string {
    return now.toISOString().slice(0, 10);
  }

  private pruneOldEntries(todayKey: string) {
    for (const key of this.dailyCounts.keys()) {
      if (key !== todayKey) {
        this.dailyCounts.delete(key);
      }
    }

    if (this.sessions.size > MAX_TRACKED_SESSIONS) {
      const oldestKey = this.sessions.keys().next().value;
      if (oldestKey) {
        this.sessions.delete(oldestKey);
      }
    }
  }

  checkAndReserve(params: {
    sessionId: string;
    isRetry: boolean;
    dailyCap?: number;
    now?: Date;
  }): { ok: true; usage: UsageSnapshot } | { ok: false; error: PreviewProviderError } {
    const {
      sessionId,
      isRetry,
      dailyCap = getDailyCapFromEnv(),
      now = new Date(),
    } = params;

    const todayKey = this.getTodayKey(now);
    this.pruneOldEntries(todayKey);

    const dailyUsed = this.dailyCounts.get(todayKey) ?? 0;
    if (dailyUsed >= dailyCap) {
      return {
        ok: false,
        error: new PreviewProviderError(
          "daily_cap_exceeded",
          "Daily preview limit reached. Please try again later.",
          429
        ),
      };
    }

    const existing = this.sessions.get(sessionId) ?? {
      totalCalls: 0,
      retriesUsed: 0,
      lastSeenAt: now.getTime(),
    };

    if (existing.totalCalls >= HARD_MAX_SESSION_CALLS) {
      return {
        ok: false,
        error: new PreviewProviderError(
          "session_cap_exceeded",
          "Preview limit reached for this session. Please try again later.",
          429
        ),
      };
    }

    if (isRetry) {
      if (existing.retriesUsed >= MAX_SESSION_RETRIES) {
        return {
          ok: false,
          error: new PreviewProviderError(
            "retry_cap_exceeded",
            "Retry limit reached for this session. Please try again later.",
            429
          ),
        };
      }
    } else {
      const regularCalls = existing.totalCalls - existing.retriesUsed;
      if (regularCalls >= MAX_SESSION_REGULAR_CALLS) {
        return {
          ok: false,
          error: new PreviewProviderError(
            "session_cap_exceeded",
            "Both previews have already been generated for this session. Please try again later.",
            429
          ),
        };
      }
    }

    const updated: SessionUsage = {
      totalCalls: existing.totalCalls + 1,
      retriesUsed: existing.retriesUsed + (isRetry ? 1 : 0),
      lastSeenAt: now.getTime(),
    };

    this.sessions.set(sessionId, updated);
    this.dailyCounts.set(todayKey, dailyUsed + 1);

    return {
      ok: true,
      usage: {
        sessionCallsUsed: updated.totalCalls,
        maxSessionCalls: HARD_MAX_SESSION_CALLS,
        retriesUsed: updated.retriesUsed,
        retriesRemaining: Math.max(0, MAX_SESSION_RETRIES - updated.retriesUsed),
        dailyCallsUsed: dailyUsed + 1,
        dailyCap,
      },
    };
  }

  getSessionSnapshot(
    sessionId: string,
    dailyCap = getDailyCapFromEnv(),
    now = new Date()
  ): UsageSnapshot {
    const todayKey = this.getTodayKey(now);
    const dailyUsed = this.dailyCounts.get(todayKey) ?? 0;
    const existing = this.sessions.get(sessionId);
    const totalCalls = existing?.totalCalls ?? 0;
    const retriesUsed = existing?.retriesUsed ?? 0;

    return {
      sessionCallsUsed: totalCalls,
      maxSessionCalls: HARD_MAX_SESSION_CALLS,
      retriesUsed,
      retriesRemaining: Math.max(0, MAX_SESSION_RETRIES - retriesUsed),
      dailyCallsUsed: dailyUsed,
      dailyCap,
    };
  }

  reset() {
    this.dailyCounts.clear();
    this.sessions.clear();
  }
}

export const defaultPreviewGuardStore = new PreviewGuardStore();

export interface ProviderCallLogEntry {
  provider: string;
  status: "ok" | "error";
  durationMs: number;
  code?: PreviewErrorCode;
}

/**
 * Minimal operational log: status and duration only.
 * Never logs images, prompt text, session IDs, or API keys.
 */
export function logProviderCall(entry: ProviderCallLogEntry): void {
  const safePayload = {
    event: "preview_provider_call",
    timestamp: new Date().toISOString(),
    provider: entry.provider,
    status: entry.status,
    durationMs: Math.max(0, Math.round(entry.durationMs)),
    ...(entry.code ? { code: entry.code } : {}),
  };
  console.info(JSON.stringify(safePayload));
}
