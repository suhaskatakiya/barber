export type RequestSecurityErrorCode =
  "cross_origin_rejected" | "origin_required" | "invalid_request" | "image_too_large";

export interface RequestSecurityFailure {
  ok: false;
  code: RequestSecurityErrorCode;
  message: string;
  httpStatus: number;
}

export interface RequestSecurityOptions {
  /** Reject state-changing requests missing Origin/Referer when true (defaults to prod/env). */
  requireOrigin?: boolean;
  /** Optional safe fallback for GET session bootstrap without Origin/Referer. */
  allowMissingOriginOnGet?: boolean;
}

const SAFE_HOSTNAME_PATTERN = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

function tryNormalizeOrigin(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === "null") return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function getAllowedOrigins(
  request: Request,
  env: Record<string, string | undefined> = process.env
): Set<string> {
  const allowed = new Set<string>();

  const requestOrigin = tryNormalizeOrigin(request.url);
  if (requestOrigin) {
    allowed.add(requestOrigin);
  }

  // Respect the Host header only when it is a clean hostname[:port] matching the request scheme.
  const hostHeader = request.headers.get("host")?.trim();
  if (hostHeader && SAFE_HOSTNAME_PATTERN.test(hostHeader) && requestOrigin) {
    try {
      const scheme = new URL(requestOrigin).protocol;
      const hostOrigin = tryNormalizeOrigin(`${scheme}//${hostHeader}`);
      if (hostOrigin) {
        allowed.add(hostOrigin);
      }
    } catch {
      // Ignore malformed request URL
    }
  }

  // Trust explicit deployment/app origin configuration.
  for (const candidate of [env.APP_ORIGIN, env.NEXT_PUBLIC_APP_URL]) {
    const normalized = tryNormalizeOrigin(candidate);
    if (normalized) allowed.add(normalized);
  }

  // Allow Vercel deployment and preview URLs when running on Vercel.
  for (const vercelHost of [
    env.VERCEL_URL,
    env.VERCEL_BRANCH_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    const trimmed = vercelHost?.trim();
    if (trimmed && SAFE_HOSTNAME_PATTERN.test(trimmed)) {
      const normalized = tryNormalizeOrigin(`https://${trimmed}`);
      if (normalized) allowed.add(normalized);
    }
  }

  // Trust x-forwarded-host only behind Vercel's proxy.
  if (env.VERCEL) {
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      ?.toLowerCase();
    if (
      forwardedHost &&
      SAFE_HOSTNAME_PATTERN.test(forwardedHost) &&
      (forwardedProto === "http" || forwardedProto === "https")
    ) {
      const normalized = tryNormalizeOrigin(`${forwardedProto}://${forwardedHost}`);
      if (normalized) allowed.add(normalized);
    }
  }

  return allowed;
}

/**
 * Validates Origin, Referer, and Fetch Metadata headers to block cross-origin
 * CSRF / unauthorized API calls while preserving legitimate same-origin requests,
 * local development, Playwright tests, and Vercel preview deployments.
 */
export function verifySameOriginRequest(
  request: Request,
  env: Record<string, string | undefined> = process.env,
  options: RequestSecurityOptions = {}
): { ok: true } | RequestSecurityFailure {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const allowedOrigins = getAllowedOrigins(request, env);

  // Immediately block explicit cross-site browser requests.
  if (secFetchSite === "cross-site") {
    return {
      ok: false,
      code: "cross_origin_rejected",
      message: "Cross-origin requests are not allowed.",
      httpStatus: 403,
    };
  }

  if (originHeader !== null) {
    const normalizedOrigin = tryNormalizeOrigin(originHeader);
    if (!normalizedOrigin || !allowedOrigins.has(normalizedOrigin)) {
      return {
        ok: false,
        code: "cross_origin_rejected",
        message: "Cross-origin requests are not allowed.",
        httpStatus: 403,
      };
    }
    return { ok: true };
  }

  // Block same-site subdomain requests unless Origin explicitly matched above.
  if (secFetchSite === "same-site") {
    return {
      ok: false,
      code: "cross_origin_rejected",
      message: "Cross-origin requests are not allowed.",
      httpStatus: 403,
    };
  }

  if (refererHeader !== null) {
    const normalizedRefererOrigin = tryNormalizeOrigin(refererHeader);
    if (!normalizedRefererOrigin || !allowedOrigins.has(normalizedRefererOrigin)) {
      return {
        ok: false,
        code: "cross_origin_rejected",
        message: "Cross-origin requests are not allowed.",
        httpStatus: 403,
      };
    }
    return { ok: true };
  }

  if (secFetchSite === "same-origin") {
    return { ok: true };
  }

  if (options.allowMissingOriginOnGet && request.method.toUpperCase() === "GET") {
    return { ok: true };
  }

  const requireOrigin =
    options.requireOrigin ??
    (env.NODE_ENV === "production" ||
      env.REQUIRE_ORIGIN_HEADER?.toLowerCase() === "true");

  if (requireOrigin) {
    return {
      ok: false,
      code: "origin_required",
      message: "A same-origin Origin header is required for this request.",
      httpStatus: 403,
    };
  }

  return { ok: true };
}

export async function readBoundedJsonObject(
  request: Request,
  maxBytes: number,
  tooLargeMessage = "Request body is too large."
): Promise<{ ok: true; value: Record<string, unknown> } | RequestSecurityFailure> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    return {
      ok: false,
      code: "invalid_request",
      message: "Request Content-Type must be application/json.",
      httpStatus: 415,
    };
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      return {
        ok: false,
        code: "image_too_large",
        message: tooLargeMessage,
        httpStatus: 413,
      };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      code: "invalid_request",
      message: "Could not read request body.",
      httpStatus: 400,
    };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return {
      ok: false,
      code: "image_too_large",
      message: tooLargeMessage,
      httpStatus: 413,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      code: "invalid_request",
      message: "Request body must be valid JSON.",
      httpStatus: 400,
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      code: "invalid_request",
      message: "Request body must be a JSON object.",
      httpStatus: 400,
    };
  }

  return { ok: true, value: parsed as Record<string, unknown> };
}
