import { NextResponse } from "next/server";
import { getConfiguredProviderName } from "@/lib/imageProvider/server";
import { logProviderCall } from "@/lib/previewGuards";
import {
  QuotaStoreError,
  resolvePreviewQuotaStore,
  type PreviewQuotaStore,
} from "@/lib/previewQuotaStore";
import { verifySameOriginRequest } from "@/lib/requestSecurity";
import {
  getSessionMintCapFromEnv,
  resolveServerSession,
  serializeSessionSetCookie,
  type ResolvedSessionCookie,
} from "@/lib/sessionCookie";

export interface SessionRouteDeps {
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

export async function handleSessionGet(
  request: Request,
  deps: SessionRouteDeps = {}
): Promise<NextResponse> {
  const env = deps.env ?? process.env;
  const startedAt = Date.now();

  const originCheck = verifySameOriginRequest(request, env, {
    allowMissingOriginOnGet: true,
  });
  if (!originCheck.ok) {
    return NextResponse.json(
      {
        error: {
          code: originCheck.code,
          message: originCheck.message,
        },
      },
      { status: originCheck.httpStatus, headers: buildHeaders() }
    );
  }

  const session = resolveServerSession(request, env);

  // Reusing an existing valid server session never consumes the session-mint cap.
  if (session.isNew) {
    const providerName = getConfiguredProviderName(env);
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
        return NextResponse.json(
          {
            error: {
              code: resolvedStore.error.code,
              message: resolvedStore.error.message,
            },
          },
          { status: resolvedStore.error.httpStatus, headers: buildHeaders() }
        );
      }
      quotaStore = resolvedStore.store;
    }

    try {
      const allowed = await quotaStore.checkSessionMintAllowance({
        perMinuteCap: getSessionMintCapFromEnv(env),
      });
      if (!allowed) {
        logProviderCall({
          provider: providerName,
          status: "error",
          durationMs: Date.now() - startedAt,
          code: "rate_limit_exceeded",
        });
        return NextResponse.json(
          {
            error: {
              code: "rate_limit_exceeded",
              message: "Too many new sessions right now. Please try again in a moment.",
            },
          },
          { status: 429, headers: buildHeaders() }
        );
      }
    } catch (err) {
      const storeErr =
        err instanceof QuotaStoreError
          ? err
          : new QuotaStoreError(
              "storage_unavailable",
              "Session service is temporarily unavailable. Please try again later.",
              503
            );
      return NextResponse.json(
        {
          error: {
            code: storeErr.code,
            message: storeErr.message,
          },
        },
        { status: storeErr.httpStatus, headers: buildHeaders() }
      );
    }
  }

  return NextResponse.json(
    {
      status: "ok",
      sessionActive: true,
    },
    { headers: buildHeaders(session) }
  );
}
