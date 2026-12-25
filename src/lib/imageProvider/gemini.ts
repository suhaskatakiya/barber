import {
  buildBeardEditPrompt,
  PREVIEW_SYSTEM_INSTRUCTION,
} from "@/content/previewPrompts";
import { decodeAndVerifyOutputImageBuffer } from "@/lib/imageDecodeServer";
import { detectImageFormat } from "@/lib/imageValidation";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  buildOptionMeta,
  getTimeoutFromEnv,
  parseAndValidateImageDataUrl,
  PreviewProviderError,
  type AllowedImageMimeType,
} from "@/lib/previewGuards";
import type { BeardPreferences, PreviewOption, PreviewVariant } from "@/lib/types";
import type { GeneratePreviewsInput, ImageProvider } from "./types";

export const DEFAULT_GEMINI_IMAGE_MODEL = "gemini-nano-banana-2.1";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const SAFE_MODEL_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;
export const MAX_OUTPUT_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB output safety cap

const BLOCKED_FINISH_REASONS = new Set([
  "SAFETY",
  "IMAGE_SAFETY",
  "IMAGE_PROHIBITED_CONTENT",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "RECITATION",
]);

interface GeminiInlineData {
  mimeType?: string;
  mime_type?: string;
  data?: string;
}

interface GeminiPart {
  inlineData?: GeminiInlineData;
  inline_data?: GeminiInlineData;
  text?: string;
}

interface GeminiResponsePayload {
  promptFeedback?: {
    blockReason?: string;
  };
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: GeminiPart[];
    };
  }>;
}

export interface GeminiEditConfig {
  apiKey: string;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export function getGeminiModelFromEnv(
  env: Record<string, string | undefined> = process.env
): string {
  const configured = env.GEMINI_IMAGE_MODEL?.trim();
  if (!configured || !SAFE_MODEL_ID_PATTERN.test(configured)) {
    return DEFAULT_GEMINI_IMAGE_MODEL;
  }
  return configured;
}

function normalizeImageMimeType(raw?: string): AllowedImageMimeType | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  return ALLOWED_IMAGE_MIME_TYPES.includes(lower as AllowedImageMimeType)
    ? (lower as AllowedImageMimeType)
    : null;
}

export async function extractEditedImageFromGeminiResponse(
  payload: unknown
): Promise<string> {
  if (!payload || typeof payload !== "object") {
    throw new PreviewProviderError(
      "empty_result",
      "The preview service returned an empty response. Please try again.",
      502
    );
  }

  const data = payload as GeminiResponsePayload;

  if (data.promptFeedback?.blockReason) {
    throw new PreviewProviderError(
      "blocked",
      "This photo could not be processed by the preview service safety filter. Please try another well-lit photo.",
      502
    );
  }

  const candidate = data.candidates?.[0];
  if (!candidate) {
    throw new PreviewProviderError(
      "empty_result",
      "No preview image was returned. Please try again.",
      502
    );
  }

  const finishReason = candidate.finishReason?.toUpperCase();
  if (finishReason && BLOCKED_FINISH_REASONS.has(finishReason)) {
    throw new PreviewProviderError(
      "blocked",
      "This preview was blocked by the image service safety filter. Please try another photo or slightly different settings.",
      502
    );
  }

  if (finishReason === "NO_IMAGE") {
    throw new PreviewProviderError(
      "empty_result",
      "The preview service could not generate an image for this request. Please try again.",
      502
    );
  }

  const parts = candidate.content?.parts ?? [];
  for (const part of parts) {
    const inline = part.inlineData ?? part.inline_data;
    const base64 = inline?.data?.replace(/\s+/g, "");
    const mimeType = normalizeImageMimeType(inline?.mimeType ?? inline?.mime_type);
    if (base64 && mimeType) {
      // Guard against unexpectedly large upstream payloads before decoding.
      const maxBase64Len = Math.ceil((MAX_OUTPUT_IMAGE_BYTES * 4) / 3) + 16;
      if (base64.length > maxBase64Len) {
        throw new PreviewProviderError(
          "provider_error",
          "The preview service returned an unexpectedly large image. Please try again.",
          502
        );
      }
      const outputBytes = Buffer.from(base64, "base64");
      if (outputBytes.byteLength > MAX_OUTPUT_IMAGE_BYTES) {
        throw new PreviewProviderError(
          "provider_error",
          "The preview service returned an unexpectedly large image. Please try again.",
          502
        );
      }
      const detected = detectImageFormat(outputBytes);
      if (detected && detected === mimeType) {
        const decodedOk = await decodeAndVerifyOutputImageBuffer(
          outputBytes,
          mimeType,
          MAX_OUTPUT_IMAGE_BYTES
        );
        if (decodedOk) {
          return `data:${mimeType};base64,${base64}`;
        }
      }
    }
  }

  throw new PreviewProviderError(
    "empty_result",
    "The preview service did not include an edited image. Please try again.",
    502
  );
}

/**
 * Calls the Gemini REST generateContent endpoint for a single beard-only preview edit.
 * Sends ONLY the front photo (never the 45° reference photo) and passes the API key
 * strictly in the x-goog-api-key header.
 */
export async function editSingleBeardPreviewWithGemini(params: {
  frontImageMimeType: AllowedImageMimeType;
  frontImageBase64: string;
  preferences: BeardPreferences;
  variant: PreviewVariant;
  config: GeminiEditConfig;
}): Promise<Omit<PreviewOption, "sideImageUrl">> {
  const { frontImageMimeType, frontImageBase64, preferences, variant, config } = params;

  const rawModel = config.model?.trim() || DEFAULT_GEMINI_IMAGE_MODEL;
  const model = SAFE_MODEL_ID_PATTERN.test(rawModel)
    ? rawModel
    : DEFAULT_GEMINI_IMAGE_MODEL;
  const timeoutMs = config.timeoutMs ?? getTimeoutFromEnv();
  const fetchFn = config.fetchImpl ?? fetch;

  const meta = buildOptionMeta(preferences, variant);
  const prompt = buildBeardEditPrompt(meta.effectivePrefs, variant);

  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

  const requestBody = {
    // Request-level opt-out from Google AI Studio project request logging/storage
    // (overrides the Oct 26, 2026 store=true default on new paid projects).
    // Note: this does NOT guarantee Zero Data Retention for abuse-monitoring logs.
    store: false,
    // Separate trusted beard-only rules from user-supplied preferences and notes.
    systemInstruction: {
      parts: [{ text: PREVIEW_SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: frontImageMimeType,
              data: frontImageBase64,
            },
          },
          {
            text: prompt,
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["IMAGE"],
      imageConfig: {
        aspectRatio: "3:4",
        imageSize: "1K",
      },
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey,
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new PreviewProviderError(
        "timeout",
        "Preview generation timed out after 30 seconds. Please try again.",
        504
      );
    }
    throw new PreviewProviderError(
      "provider_error",
      "Could not reach the preview service right now. Please try again.",
      502
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new PreviewProviderError(
      "provider_error",
      `The preview service returned an error (HTTP ${response.status}). Please try again.`,
      502
    );
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new PreviewProviderError(
      "empty_result",
      "The preview service returned unreadable data. Please try again.",
      502
    );
  }

  const editedImageUrl = await extractEditedImageFromGeminiResponse(json);

  return {
    id: meta.id,
    variant,
    title: meta.title,
    summary: meta.summary,
    illustrativeLabel: "Illustrative preview",
    frontImageUrl: editedImageUrl,
    guideOverlay: {
      shape: meta.effectivePrefs.shape,
      length: meta.effectivePrefs.length,
      neckline: meta.effectivePrefs.neckline,
      cheekline: meta.effectivePrefs.cheekline,
    },
    feasibilityNote: meta.feasibilityNote,
    checkInPersonItems: meta.checkInPersonItems,
    source: "remote",
  };
}

/**
 * Factory implementing the shared ImageProvider interface for Gemini.
 * Edits Option A and Option B from the front photo only; keeps the 45° side photo
 * untouched locally as the barber's reference image.
 */
export function createGeminiImageProvider(config: GeminiEditConfig): ImageProvider {
  return {
    id: "gemini",
    isMock: false,

    async generatePreviews(input: GeneratePreviewsInput): Promise<PreviewOption[]> {
      const parsed = parseAndValidateImageDataUrl(input.frontPhoto.dataUrl);
      if (!parsed.ok) {
        throw parsed.error;
      }

      const [optionA, optionB] = await Promise.all([
        editSingleBeardPreviewWithGemini({
          frontImageMimeType: parsed.value.mimeType,
          frontImageBase64: parsed.value.base64,
          preferences: input.preferences,
          variant: "primary",
          config,
        }),
        editSingleBeardPreviewWithGemini({
          frontImageMimeType: parsed.value.mimeType,
          frontImageBase64: parsed.value.base64,
          preferences: input.preferences,
          variant: "softer",
          config,
        }),
      ]);

      return [
        { ...optionA, sideImageUrl: input.sidePhoto.dataUrl },
        { ...optionB, sideImageUrl: input.sidePhoto.dataUrl },
      ];
    },
  };
}
