import { NextResponse } from "next/server";
import { CONSENT_VERSION } from "@/lib/consent";
import { getConfiguredProviderName } from "@/lib/imageProvider/server";
import { logProviderCall } from "@/lib/previewGuards";
import {
  QuotaStoreError,
  resolvePreviewQuotaStore,
  SESSION_TTL_SECONDS,
  type PreviewQuotaStore,
} from "@/lib/previewQuotaStore";
import { readBoundedJsonObject, verifySameOriginRequest } from "@/lib/requestSecurity";
import {
  getSessionMintCapFromEnv,
  readExistingServerSession,
  resolveServerSession,
  serializeSessionSetCookie,
  type ResolvedSessionCookie,
} from "@/lib/sessionCookie";

export const MAX_CONSENT_BODY_BYTES = 4 * 1024; // 4 KB strict limit

export interface ConsentRouteDeps {
  env?: Record<string, string | undefined>;
  quotaStore?: PreviewQuotaStore;
  redisFetchImpl?: typeof fetch;
}

function buildHeaders(session?: ResolvedSessionCookie): Headers {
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
    headers: buildHeaders(session),
  });
}

function resolveStoreOrResponse(
  env: Record<string, string | undefined>,
  deps: ConsentRouteDeps,
  startedAt: number
):
  | { ok: true; store: PreviewQuotaStore; providerName: string }
  | { ok: false; response: NextResponse } {
  const providerName = getConfiguredProviderName(env);
  if (deps.quotaStore) {
    return { ok: true, store: deps.quotaStore, providerName };
  }
  const resolved = resolvePreviewQuotaStore(env, {
    liveProviderActive: providerName !== "mock",
    fetchImpl: deps.redisFetchImpl,
  });
  if (!resolved.ok) {
    logProviderCall({
      provider: providerName,
      status: "error",
      durationMs: Date.now() - startedAt,
      code: resolved.error.code,
    });
    return {
      ok: false,
      response: jsonNoStore(
        {
          error: {
            code: resolved.error.code,
            message: resolved.error.message,
          },
        },
        resolved.error.httpStatus
      ),
    };
  }
  return { ok: true, store: resolved.store, providerName };
}

/**
 * GET /api/consent
 * Returns whether the existing server-managed session has recorded required consent.
 * Never creates a new session cookie and never exposes secrets or session IDs.
 */
export async function handleConsentGet(
  request: Request,
  deps: ConsentRouteDeps = {}
): Promise<NextResponse> {
  const env = deps.env ?? process.env;
  const startedAt = Date.now();

  const originCheck = verifySameOriginRequest(request, env, {
    allowMissingOriginOnGet: true,
  });
  if (!originCheck.ok) {
    return jsonNoStore(
      { error: { code: originCheck.code, message: originCheck.message } },
      originCheck.httpStatus
    );
  }

  const existingSessionId = readExistingServerSession(request, env);
  if (!existingSessionId) {
    return jsonNoStore({
      status: "ok",
      consent: {
        requiredGranted: false,
        version: null,
      },
    });
  }

  const storeResult = resolveStoreOrResponse(env, deps, startedAt);
  if (!storeResult.ok) return storeResult.response;

  try {
    const status = await storeResult.store.getConsentStatus(existingSessionId);
    const matchesVersion = status.granted && status.version === CONSENT_VERSION;
    return jsonNoStore({
      status: "ok",
      consent: {
        requiredGranted: matchesVersion,
        version: matchesVersion ? status.version : null,
      },
    });
  } catch (err) {
    const storeErr =
      err instanceof QuotaStoreError
        ? err
        : new QuotaStoreError(
            "storage_unavailable",
            "Consent service is temporarily unavailable. Please try again later.",
            503
          );
    return jsonNoStore(
      { error: { code: storeErr.code, message: storeErr.message } },
      storeErr.httpStatus
    );
  }
}

/**
 * POST /api/consent
 * Binds explicit 18+ age and brief-only processing consent acknowledgement to the
 * server-managed HttpOnly session. Marketing consent is deliberately excluded so
 * optional marketing consent can never be mixed with essential processing consent.
 */
export async function handleConsentPost(
  request: Request,
  deps: ConsentRouteDeps = {}
): Promise<NextResponse> {
  const env = deps.env ?? process.env;
  const startedAt = Date.now();

  const originCheck = verifySameOriginRequest(request, env);
  if (!originCheck.ok) {
    return jsonNoStore(
      { error: { code: originCheck.code, message: originCheck.message } },
      originCheck.httpStatus
    );
  }

  const parsedBody = await readBoundedJsonObject(
    request,
    MAX_CONSENT_BODY_BYTES,
    "Consent request body is too large."
  );
  if (!parsedBody.ok) {
    return jsonNoStore(
      { error: { code: parsedBody.code, message: parsedBody.message } },
      parsedBody.httpStatus
    );
  }

  const body = parsedBody.value;
  if (
    typeof body.isAdult18Plus !== "boolean" ||
    typeof body.briefOnlyConsent !== "boolean"
  ) {
    return jsonNoStore(
      {
        error: {
          code: "invalid_request",
          message: "Both isAdult18Plus and briefOnlyConsent must be booleans.",
        },
      },
      400
    );
  }

  const storeResult = resolveStoreOrResponse(env, deps, startedAt);
  if (!storeResult.ok) return storeResult.response;

  const session = resolveServerSession(request, env);
  const wantsGrant = body.isAdult18Plus === true && body.briefOnlyConsent === true;

  if (!wantsGrant) {
    // Allow explicit withdrawal through POST as well, without resetting quotas.
    if (!session.isNew) {
      try {
        await storeResult.store.revokeConsent({ sessionId: session.sessionId });
      } catch (err) {
        const storeErr =
          err instanceof QuotaStoreError
            ? err
            : new QuotaStoreError(
                "storage_unavailable",
                "Consent service is temporarily unavailable. Please try again later.",
                503
              );
        return jsonNoStore(
          { error: { code: storeErr.code, message: storeErr.message } },
          storeErr.httpStatus
        );
      }
    }
    return jsonNoStore(
      {
        error: {
          code: "consent_required",
          message:
            "Please confirm you are 18+ and accept the brief-only photo consent first.",
        },
      },
      403
    );
  }

  try {
    if (session.isNew) {
      const allowed = await storeResult.store.checkSessionMintAllowance({
        perMinuteCap: getSessionMintCapFromEnv(env),
      });
      if (!allowed) {
        logProviderCall({
          provider: storeResult.providerName,
          status: "error",
          durationMs: Date.now() - startedAt,
          code: "rate_limit_exceeded",
        });
        return jsonNoStore(
          {
            error: {
              code: "rate_limit_exceeded",
              message: "Too many new sessions right now. Please try again in a moment.",
            },
          },
          429
        );
      }
    }

    await storeResult.store.recordConsent({
      sessionId: session.sessionId,
      version: CONSENT_VERSION,
    });
  } catch (err) {
    const storeErr =
      err instanceof QuotaStoreError
        ? err
        : new QuotaStoreError(
            "storage_unavailable",
            "Consent service is temporarily unavailable. Please try again later.",
            503
          );
    return jsonNoStore(
      { error: { code: storeErr.code, message: storeErr.message } },
      storeErr.httpStatus
    );
  }

  return jsonNoStore(
    {
      status: "ok",
      consent: {
        requiredGranted: true,
        version: CONSENT_VERSION,
        expiresInSeconds: SESSION_TTL_SECONDS,
      },
    },
    200,
    session
  );
}

/**
 * DELETE /api/consent
 * Immediately revokes the session-bound essential consent flag without resetting
 * preview usage or retry counters.
 */
export async function handleConsentDelete(
  request: Request,
  deps: ConsentRouteDeps = {}
): Promise<NextResponse> {
  const env = deps.env ?? process.env;
  const startedAt = Date.now();

  const originCheck = verifySameOriginRequest(request, env);
  if (!originCheck.ok) {
    return jsonNoStore(
      { error: { code: originCheck.code, message: originCheck.message } },
      originCheck.httpStatus
    );
  }

  const existingSessionId = readExistingServerSession(request, env);
  if (!existingSessionId) {
    return jsonNoStore({
      status: "ok",
      consent: { requiredGranted: false },
    });
  }

  const storeResult = resolveStoreOrResponse(env, deps, startedAt);
  if (!storeResult.ok) return storeResult.response;

  try {
    await storeResult.store.revokeConsent({ sessionId: existingSessionId });
  } catch (err) {
    const storeErr =
      err instanceof QuotaStoreError
        ? err
        : new QuotaStoreError(
            "storage_unavailable",
            "Consent service is temporarily unavailable. Please try again later.",
            503
          );
    return jsonNoStore(
      { error: { code: storeErr.code, message: storeErr.message } },
      storeErr.httpStatus
    );
  }

  return jsonNoStore({
    status: "ok",
    consent: { requiredGranted: false },
  });
}
