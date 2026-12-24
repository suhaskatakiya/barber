import { describe, expect, it } from "vitest";
import { buildSessionRedisKey } from "@/lib/previewQuotaStore";
import {
  createSessionCookieValue,
  DEV_SESSION_COOKIE_NAME,
  PROD_SESSION_COOKIE_NAME,
  resolveServerSession,
  serializeSessionSetCookie,
} from "@/lib/sessionCookie";

const TEST_SECRET = "super_strong_test_hmac_secret_value_123456";

describe("server-managed HttpOnly session cookies", () => {
  it("generates unique unpredictable CSPRNG session tokens", () => {
    const a = createSessionCookieValue({});
    const b = createSessionCookieValue({});

    expect(a.sessionId).not.toBe(b.sessionId);
    expect(a.sessionId.length).toBeGreaterThanOrEqual(40);
  });

  it("issues Secure HttpOnly SameSite=Lax __Host- cookie over HTTPS", () => {
    const req = new Request("https://beardbrief.app/api/session", {
      method: "GET",
    });
    const session = resolveServerSession(req, { SESSION_SECRET: TEST_SECRET });
    expect(session.isNew).toBe(true);
    expect(session.secure).toBe(true);
    expect(session.cookieName).toBe(PROD_SESSION_COOKIE_NAME);

    const setCookie = serializeSessionSetCookie(session);
    expect(setCookie).toContain(`${PROD_SESSION_COOKIE_NAME}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toContain("Max-Age=86400");
  });

  it("reuses valid signed cookies and rejects tampered or forged cookies", () => {
    const initial = createSessionCookieValue({ SESSION_SECRET: TEST_SECRET });
    const validReq = new Request("https://beardbrief.app/api/preview", {
      method: "POST",
      headers: {
        Cookie: `${PROD_SESSION_COOKIE_NAME}=${initial.cookieValue}`,
      },
    });
    const reused = resolveServerSession(validReq, { SESSION_SECRET: TEST_SECRET });
    expect(reused.isNew).toBe(false);
    expect(reused.shouldSetCookie).toBe(false);
    expect(reused.sessionId).toBe(initial.sessionId);

    // Tampered signature must NOT be accepted
    const tamperedReq = new Request("https://beardbrief.app/api/preview", {
      method: "POST",
      headers: {
        Cookie: `${PROD_SESSION_COOKIE_NAME}=${initial.sessionId}.${"a".repeat(43)}`,
      },
    });
    const rejected = resolveServerSession(tamperedReq, {
      SESSION_SECRET: TEST_SECRET,
    });
    expect(rejected.isNew).toBe(true);
    expect(rejected.sessionId).not.toBe(initial.sessionId);

    // Arbitrary forged unsigned cookie must NOT be accepted when signing secret is configured
    const forgedReq = new Request("http://127.0.0.1:3000/api/preview", {
      method: "POST",
      headers: {
        Cookie: `${DEV_SESSION_COOKIE_NAME}=${"x".repeat(43)}`,
      },
    });
    const forgedResult = resolveServerSession(forgedReq, {
      SESSION_SECRET: TEST_SECRET,
    });
    expect(forgedResult.isNew).toBe(true);
    expect(forgedResult.sessionId).not.toBe("x".repeat(43));
  });

  it("hashes session tokens before constructing Redis keys", () => {
    const { sessionId } = createSessionCookieValue({});
    const redisKey = buildSessionRedisKey(sessionId);
    expect(redisKey.startsWith("beardbrief:v1:session:")).toBe(true);
    expect(redisKey).not.toContain(sessionId);
  });
});
