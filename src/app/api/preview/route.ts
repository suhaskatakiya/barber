import { NextResponse } from "next/server";
import {
  editSingleBeardPreviewWithGemini,
  getGeminiModelFromEnv,
} from "@/lib/imageProvider/gemini";
import { getConfiguredProviderName } from "@/lib/imageProvider/server";
import {
  buildOptionMeta,
  defaultPreviewGuardStore,
  getDailyCapFromEnv,
  getTimeoutFromEnv,
  logProviderCall,
  PreviewProviderError,
  validatePreviewRequest,
  type PreviewGuardStore,
} from "@/lib/previewGuards";

export const dynamic = "force-dynamic";

export interface PreviewRouteDeps {
  env?: Record<string, string | undefined>;
  guardStore?: PreviewGuardStore;
  fetchImpl?: typeof fetch;
}

/**
 * Testable handler for POST /api/preview.
 * Never persists input or output images on the server and never exposes API keys.
 */
export async function handlePreviewPost(
  request: Request,
  deps: PreviewRouteDeps = {}
): Promise<NextResponse> {
  const env = deps.env ?? process.env;
  const guardStore = deps.guardStore ?? defaultPreviewGuardStore;
  const startedAt = Date.now();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "invalid_request",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 }
    );
  }

  const validation = validatePreviewRequest(rawBody);
  if (!validation.ok) {
    return NextResponse.json(
      {
        error: {
          code: validation.error.code,
          message: validation.error.message,
        },
      },
      { status: validation.error.httpStatus }
    );
  }

  const { sessionId, optionVariant, isRetry, frontImage, frontDataUrl, preferences } =
    validation.value;

  const providerName = getConfiguredProviderName(env);
  const dailyCap = getDailyCapFromEnv(env);

  // Mock fallback when no real provider key is configured: never consumes live call budget.
  if (providerName === "mock") {
    const meta = buildOptionMeta(preferences, optionVariant);

    // Optional error simulation strictly in mock mode for UI retry verification.
    if (
      rawBody &&
      typeof rawBody === "object" &&
      (rawBody as Record<string, unknown>).simulateError === true
    ) {
      logProviderCall({
        provider: "mock",
        status: "error",
        durationMs: Date.now() - startedAt,
        code: "provider_error",
      });
      return NextResponse.json(
        {
          error: {
            code: "provider_error",
            message:
              "Preview generation was interrupted (mock simulation). Please try again.",
          },
          provider: "mock",
        },
        { status: 502 }
      );
    }

    logProviderCall({
      provider: "mock",
      status: "ok",
      durationMs: Date.now() - startedAt,
    });

    return NextResponse.json({
      provider: "mock",
      option: {
        id: meta.id,
        variant: optionVariant,
        title: meta.title,
        summary: meta.summary,
        illustrativeLabel: "Illustrative preview",
        frontImageUrl: frontDataUrl,
        guideOverlay: {
          shape: meta.effectivePrefs.shape,
          length: meta.effectivePrefs.length,
          neckline: meta.effectivePrefs.neckline,
          cheekline: meta.effectivePrefs.cheekline,
        },
        feasibilityNote: meta.feasibilityNote,
        checkInPersonItems: meta.checkInPersonItems,
        source: "mock",
      },
      usage: guardStore.getSessionSnapshot(sessionId, dailyCap),
    });
  }

  // Enforce per-session (2 regular + 1 retry = 3 hard max) and daily caps before calling Gemini.
  const reservation = guardStore.checkAndReserve({
    sessionId,
    isRetry,
    dailyCap,
  });

  if (!reservation.ok) {
    logProviderCall({
      provider: providerName,
      status: "error",
      durationMs: Date.now() - startedAt,
      code: reservation.error.code,
    });

    return NextResponse.json(
      {
        error: {
          code: reservation.error.code,
          message: reservation.error.message,
        },
        usage: guardStore.getSessionSnapshot(sessionId, dailyCap),
      },
      { status: reservation.error.httpStatus }
    );
  }

  try {
    const edited = await editSingleBeardPreviewWithGemini({
      frontImageMimeType: frontImage.mimeType,
      frontImageBase64: frontImage.base64,
      preferences,
      variant: optionVariant,
      config: {
        apiKey: env.GEMINI_API_KEY!.trim(),
        model: getGeminiModelFromEnv(env),
        timeoutMs: getTimeoutFromEnv(env),
        fetchImpl: deps.fetchImpl,
      },
    });

    logProviderCall({
      provider: providerName,
      status: "ok",
      durationMs: Date.now() - startedAt,
    });

    return NextResponse.json({
      provider: providerName,
      option: edited,
      usage: reservation.usage,
    });
  } catch (err) {
    const providerError =
      err instanceof PreviewProviderError
        ? err
        : new PreviewProviderError(
            "provider_error",
            "Could not generate your preview right now. Please try again.",
            502
          );

    logProviderCall({
      provider: providerName,
      status: "error",
      durationMs: Date.now() - startedAt,
      code: providerError.code,
    });

    return NextResponse.json(
      {
        error: {
          code: providerError.code,
          message: providerError.message,
        },
        provider: providerName,
        usage: reservation.usage,
      },
      { status: providerError.httpStatus }
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  return handlePreviewPost(request);
}
