import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  DEFAULT_SESSION_CREATE_PER_MIN_CAP,
  SESSION_TTL_SECONDS,
} from "@/lib/previewQuotaStore";

export function getSessionMintCapFromEnv(
  env: Record<string, string | undefined> = process.env
): number {
  const raw = env.SESSION_CREATE_PER_MIN_CAP;
  if (!raw) return DEFAULT_SESSION_CREATE_PER_MIN_CAP;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return DEFAULT_SESSION_CREATE_PER_MIN_CAP;
  }
  return parsed;
}

export const DEV_SESSION_COOKIE_NAME = "bb_session";
export const PROD_SESSION_COOKIE_NAME = "__Host-bb_session";

const RAW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;
const SIGNED_TOKEN_PATTERN = /^([A-Za-z0-9_-]{32,128})\.([A-Za-z0-9_-]{43})$/;

export interface ResolvedSessionCookie {
  sessionId: string;
  cookieName: string;
  cookieValue: string;
  isNew: boolean;
  shouldSetCookie: boolean;
  secure: boolean;
}

export function isSessionSigningConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(env.SESSION_SECRET && env.SESSION_SECRET.trim().length >= 16);
}

export function isHttpsRequest(request: Request): boolean {
  if (request.url.startsWith("https://")) {
    return true;
  }
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (!forwardedProto) return false;
  return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
}

function getSigningSecret(env: Record<string, string | undefined>): string | null {
  const secret = env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 16) return null;
  return secret;
}

function signToken(rawId: string, secret: string): string {
  return createHmac("sha256", secret).update(rawId).digest("base64url");
}

function verifySignedToken(token: string, secret: string): string | null {
  const match = token.match(SIGNED_TOKEN_PATTERN);
  if (!match) return null;
  const [, rawId, providedSig] = match;
  const expectedSig = signToken(rawId, secret);

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return null;
  if (!timingSafeEqual(a, b)) return null;
  return rawId;
}

export function createSessionCookieValue(
  env: Record<string, string | undefined> = process.env
): { sessionId: string; cookieValue: string } {
  const sessionId = randomBytes(32).toString("base64url");
  const secret = getSigningSecret(env);
  if (secret) {
    return {
      sessionId,
      cookieValue: `${sessionId}.${signToken(sessionId, secret)}`,
    };
  }
  return { sessionId, cookieValue: sessionId };
}

function parseCookieHeader(header: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!header) return map;

  for (const part of header.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    try {
      map.set(name, decodeURIComponent(rawValue));
    } catch {
      map.set(name, rawValue);
    }
  }
  return map;
}

export function resolveServerSession(
  request: Request,
  env: Record<string, string | undefined> = process.env
): ResolvedSessionCookie {
  const secure = isHttpsRequest(request);
  const cookieName = secure ? PROD_SESSION_COOKIE_NAME : DEV_SESSION_COOKIE_NAME;
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const candidate =
    cookies.get(PROD_SESSION_COOKIE_NAME) ?? cookies.get(DEV_SESSION_COOKIE_NAME);

  const secret = getSigningSecret(env);

  if (candidate) {
    if (secret) {
      const verified = verifySignedToken(candidate, secret);
      if (verified) {
        return {
          sessionId: verified,
          cookieName,
          cookieValue: candidate,
          isNew: false,
          shouldSetCookie: false,
          secure,
        };
      }
    } else if (RAW_TOKEN_PATTERN.test(candidate)) {
      return {
        sessionId: candidate,
        cookieName,
        cookieValue: candidate,
        isNew: false,
        shouldSetCookie: false,
        secure,
      };
    }
  }

  const fresh = createSessionCookieValue(env);
  return {
    sessionId: fresh.sessionId,
    cookieName,
    cookieValue: fresh.cookieValue,
    isNew: true,
    shouldSetCookie: true,
    secure,
  };
}

export function serializeSessionSetCookie(session: ResolvedSessionCookie): string {
  const parts = [
    `${session.cookieName}=${encodeURIComponent(session.cookieValue)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (session.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

/**
 * Checks whether a request already carries a valid server-issued session cookie
 * (never creates a new session). Used when strict server-cookie presence is required.
 */
export function readExistingServerSession(
  request: Request,
  env: Record<string, string | undefined> = process.env
): string | null {
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const candidate =
    cookies.get(PROD_SESSION_COOKIE_NAME) ?? cookies.get(DEV_SESSION_COOKIE_NAME);
  if (!candidate) return null;

  const secret = getSigningSecret(env);
  if (secret) {
    return verifySignedToken(candidate, secret);
  }
  return RAW_TOKEN_PATTERN.test(candidate) ? candidate : null;
}
