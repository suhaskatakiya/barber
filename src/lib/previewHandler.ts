import { NextResponse } from "next/server";
import { CONSENT_VERSION } from "@/lib/consent";
import { decodeAndVerifyImageBuffer } from "@/lib/imageDecodeServer";
import {
  editSingleBeardPreviewWithGemini,
  getGeminiModelFromEnv,
} from "@/lib/imageProvider/gemini";
import { getConfiguredProviderName } from "@/lib/imageProvider/server";
import {
  buildOptionMeta,
  getDailyCapFromEnv,
  getTimeoutFromEnv,
  logProviderCall,
  MAX_JSON_BODY_BYTES,
  PreviewProviderError,
  validatePreviewRequest,
} from "@/lib/previewGuards";
import {
  QuotaStoreError,
  resolvePreviewQuotaStore,
  type PreviewQuotaStore,
} from "@/lib/previewQuotaStore";
import { readBoundedJsonObject, verifySameOriginRequest } from "@/lib/requestSecurity";
import {
  resolveServerSession,
  serializeSessionSetCookie,
  type ResolvedSessionCookie,
} from "@/lib/sessionCookie";

export interface PreviewRouteDeps {
  env?: Record<string, string | undefined>;
  quotaStore?: PreviewQuotaStore;
  fetchImpl?: typeof fetch;
  redisFetchImpl?: typeof fetch;
}

function buildResponseHeaders(session?: ResolvedSessionCookie): Headers {
  const headers = new Headers({
    "Cache-Control": "no-store, private, max-age=0",
    Pragma: "no-cache",
  });
  if (session?.shouldSetCookie) {
    headers.append("Set-Cookie", serializeSessionSetCookie(session));
  }
  return headers;
}

function jsonNoStore(
  body: unknown,
  status = 200,
  session?: ResolvedSessionCookie
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: buildResponseHeaders(session),
  });
}

/**
 * Testable handler for POST /api/preview.
 * - Uses server-managed HttpOnly session cookies (never trusts client body.sessionId).
 * - Uses durable Upstash Redis quota storage in production with live previews.
 * - Never persists input or output images on the server and never exposes API keys.
 */
export async function handlePreviewPost(
  request: Request,
  deps: PreviewRouteDeps = {}
): Promise<NextResponse> {
  const env = deps.env ?? process.env;
  const startedAt = Date.now();

  // 1. CSRF / Origin / Fetch Metadata protection before reading large bodies.
  const originCheck = verifySameOriginRequest(request, env);
  if (!originCheck.ok) {
    return jsonNoStore(
      {
        error: {
          code: originCheck.code,
          message: originCheck.message,
        },
      },
      originCheck.httpStatus
    );
  }

  // 2. Bounded JSON object parsing (checks Content-Type, Content-Length, raw byte cap).
  const parsedBody = await readBoundedJsonObject(
    request,
    MAX_JSON_BODY_BYTES,
    "Request is too large. Please try a smaller photo (under 4 MB)."
  );
  if (!parsedBody.ok) {
    return jsonNoStore(
      {
        error: {
          code: parsedBody.code,
          message: parsedBody.message,
        },
      },
      parsedBody.httpStatus
    );
  }

  const rawBody = parsedBody.value;

  const validation = validatePreviewRequest(rawBody);
  if (!validation.ok) {
    return jsonNoStore(
      {
        error: {
          code: validation.error.code,
          message: validation.error.message,
        },
      },
      validation.error.httpStatus
    );
  }

  const { optionVariant, isRetry, frontImage, frontDataUrl, preferences } =
    validation.value;

  // Full server-side pixel decode verifies the uploaded image is genuinely valid,
  // uncorrupted, non-animated, and within dimension/pixel-bomb limits before any
  // provider call (including mock mode).
  const decodedCheck = await decodeAndVerifyImageBuffer(
    Buffer.from(frontImage.base64, "base64"),
    frontImage.mimeType
  );
  if (!decodedCheck.ok) {
    return jsonNoStore(
      {
        error: {
          code: decodedCheck.code,
          message: decodedCheck.message,
        },
      },
      decodedCheck.httpStatus
    );
  }

  // Always resolve session identity from the server-managed HttpOnly cookie.
  const session = resolveServerSession(request, env);
  const providerName = getConfiguredProviderName(env);
  const dailyCap = getDailyCapFromEnv(env);

  // Resolve durable quota store (never silently downgrade live production to memory).
  let quotaStore: PreviewQuotaStore;
  if (deps.quotaStore) {
    quotaStore = deps.quotaStore;
  } else {
    const resolvedStore = resolvePreviewQuotaStore(env, {
      liveProviderActive: providerName !== "mock",
      fetchImpl: deps.redisFetchImpl,
    });
    if (!resolvedStore.ok) {
      logProviderCall({
        provider: providerName,
        status: "error",
        durationMs: Date.now() - startedAt,
        code: resolvedStore.error.code,
      });
      return jsonNoStore(
        {
          error: {
            code: resolvedStore.error.code,
            message: resolvedStore.error.message,
          },
        },
        resolvedStore.error.httpStatus,
        session
      );
    }
    quotaStore = resolvedStore.store;
  }

  // Require server-verifiable session-bound consent (never trust spoofed body.consent booleans alone).
  if (session.isNew) {
    logProviderCall({
      provider: providerName,
      status: "error",
      durationMs: Date.now() - startedAt,
      code: "consent_required",
    });
    return jsonNoStore(
      {
        error: {
          code: "consent_required",
          message:
            "Please confirm you are 18+ and accept the brief-only photo consent on /start before generating previews.",
        },
      },
      403
    );
  }

  let consentStatus;
  try {
    consentStatus = await quotaStore.getConsentStatus(session.sessionId);
  } catch (err) {
    const storeErr =
      err instanceof QuotaStoreError
        ? err
        : new QuotaStoreError(
            "storage_unavailable",
            "Consent verification service is temporarily unavailable. Please try again later.",
            503
          );
    logProviderCall({
      provider: providerName,
      status: "error",
      durationMs: Date.now() - startedAt,
      code: storeErr.code,
    });
    return jsonNoStore(
      {
        error: {
          code: storeErr.code,
          message: storeErr.message,
        },
        provider: providerName,
      },
      storeErr.httpStatus,
      session
    );
  }

  if (!consentStatus.granted || consentStatus.version !== CONSENT_VERSION) {
    logProviderCall({
      provider: providerName,
      status: "error",
      durationMs: Date.now() - startedAt,
      code: "consent_required",
    });
    return jsonNoStore(
      {
        error: {
          code: "consent_required",
          message:
            "Please confirm you are 18+ and accept the brief-only photo consent on /start before generating previews.",
        },
      },
      403,
      session
    );
  }

  // Mock fallback when no real provider key is configured: never consumes live call budget.
  if (providerName === "mock") {
    const meta = buildOptionMeta(preferences, optionVariant);

    if ((rawBody as Record<string, unknown>).simulateError === true) {
      logProviderCall({
        provider: "mock",
        status: "error",
        durationMs: Date.now() - startedAt,
        code: "provider_error",
      });
      return jsonNoStore(
        {
          error: {
            code: "provider_error",
            message:
              "Preview generation was interrupted (mock simulation). Please try again.",
          },
          provider: "mock",
        },
        502,
        session
      );
    }

    let snapshot;
    try {
      snapshot = await quotaStore.getSessionSnapshot(session.sessionId, dailyCap);
    } catch (err) {
      const storeErr =
        err instanceof QuotaStoreError
          ? err
          : new QuotaStoreError(
              "storage_unavailable",
              "Preview quota service is temporarily unavailable. Please try again later.",
              503
            );
      return jsonNoStore(
        {
          error: {
            code: storeErr.code,
            message: storeErr.message,
          },
          provider: "mock",
        },
        storeErr.httpStatus,
        session
      );
    }

    logProviderCall({
      provider: "mock",
      status: "ok",
      durationMs: Date.now() - startedAt,
    });

    return jsonNoStore(
      {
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
        usage: snapshot,
      },
      200,
      session
    );
  }

  // Atomically reserve quota across all serverless instances before calling Gemini.
  let reservation;
  try {
    reservation = await quotaStore.checkAndReserve({
      sessionId: session.sessionId,
      optionVariant,
      isRetry,
      dailyCap,
    });
  } catch (err) {
    const storeErr =
      err instanceof QuotaStoreError
        ? err
        : new QuotaStoreError(
            "storage_unavailable",
            "Preview quota service is temporarily unavailable. Please try again later.",
            503
          );
    logProviderCall({
      provider: providerName,
      status: "error",
      durationMs: Date.now() - startedAt,
      code: storeErr.code,
    });
    return jsonNoStore(
      {
        error: {
          code: storeErr.code,
          message: storeErr.message,
        },
        provider: providerName,
      },
      storeErr.httpStatus,
      session
    );
  }

  if (!reservation.ok) {
    logProviderCall({
      provider: providerName,
      status: "error",
      durationMs: Date.now() - startedAt,
      code: reservation.error.code,
    });

    let snapshot;
    try {
      snapshot = await quotaStore.getSessionSnapshot(session.sessionId, dailyCap);
    } catch {
      snapshot = undefined;
    }

    return jsonNoStore(
      {
        error: {
          code: reservation.error.code,
          message: reservation.error.message,
        },
        provider: providerName,
        ...(snapshot ? { usage: snapshot } : {}),
      },
      reservation.error.httpStatus,
      session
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

    // Mark succeeded so this option can never be charged twice.
    try {
      await quotaStore.markOptionSucceeded({
        sessionId: session.sessionId,
        optionVariant,
      });
    } catch {
      // Non-fatal: the reservation counter was already incremented atomically.
    }

    logProviderCall({
      provider: providerName,
      status: "ok",
      durationMs: Date.now() - startedAt,
    });

    const updatedUsage = {
      ...reservation.usage,
      primaryStatus:
        optionVariant === "primary" ? "succeeded" : reservation.usage.primaryStatus,
      softerStatus:
        optionVariant === "softer" ? "succeeded" : reservation.usage.softerStatus,
    };

    return jsonNoStore(
      {
        provider: providerName,
        option: edited,
        usage: updatedUsage,
      },
      200,
      session
    );
  } catch (err) {
    // Mark failed so the existing retry allowance can retry this failed variant.
    try {
      await quotaStore.markOptionFailed({
        sessionId: session.sessionId,
        optionVariant,
      });
    } catch {
      // Non-fatal: reservation counter remains consumed safely.
    }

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

    const updatedUsage = {
      ...reservation.usage,
      primaryStatus:
        optionVariant === "primary" ? "failed" : reservation.usage.primaryStatus,
      softerStatus:
        optionVariant === "softer" ? "failed" : reservation.usage.softerStatus,
    };

    return jsonNoStore(
      {
        error: {
          code: providerError.code,
          message: providerError.message,
        },
        provider: providerName,
        usage: updatedUsage,
      },
      providerError.httpStatus,
      session
    );
  }
}
