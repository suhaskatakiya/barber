import { describe, expect, it, vi } from "vitest";
import {
  buildDailyRedisKey,
  buildSessionRedisKey,
  DAILY_TTL_SECONDS,
  getQuotaStoreConfigStatus,
  InMemoryPreviewQuotaStore,
  resolvePreviewQuotaStore,
  SESSION_TTL_SECONDS,
  UpstashRedisQuotaStore,
} from "@/lib/previewQuotaStore";

describe("InMemoryPreviewQuotaStore (non-production)", () => {
  it("tracks primary and softer previews independently and blocks double-charging succeeded options", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const now = new Date("2026-12-24T12:00:00Z");

    expect(store.mode).toBe("memory-dev");
    expect(store.isDurable).toBe(false);

    const a = await store.checkAndReserve({
      sessionId: "sess_alpha",
      optionVariant: "primary",
      isRetry: false,
      dailyCap: 10,
      now,
    });
    expect(a.ok).toBe(true);

    // Concurrent duplicate request for same pending variant is rejected (409)
    const dupPending = await store.checkAndReserve({
      sessionId: "sess_alpha",
      optionVariant: "primary",
      isRetry: false,
      dailyCap: 10,
      now,
    });
    expect(dupPending.ok).toBe(false);
    if (!dupPending.ok) {
      expect(dupPending.error.code).toBe("request_in_flight");
      expect(dupPending.error.httpStatus).toBe(409);
    }

    // Option B can run independently in parallel
    const b = await store.checkAndReserve({
      sessionId: "sess_alpha",
      optionVariant: "softer",
      isRetry: false,
      dailyCap: 10,
      now,
    });
    expect(b.ok).toBe(true);

    await store.markOptionSucceeded({
      sessionId: "sess_alpha",
      optionVariant: "primary",
      now,
    });

    // Succeeded preview cannot be charged twice (even as retry)
    const chargeAgain = await store.checkAndReserve({
      sessionId: "sess_alpha",
      optionVariant: "primary",
      isRetry: true,
      dailyCap: 10,
      now,
    });
    expect(chargeAgain.ok).toBe(false);
    if (!chargeAgain.ok) {
      expect(chargeAgain.error.code).toBe("variant_already_succeeded");
      expect(chargeAgain.error.httpStatus).toBe(409);
    }
  });

  it("enforces 2 failed initial calls + 1 retry atomically under concurrency", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const now = new Date("2026-12-24T12:00:00Z");

    const r1 = await store.checkAndReserve({
      sessionId: "sess_race",
      optionVariant: "primary",
      isRetry: false,
      dailyCap: 10,
      now,
    });
    const r2 = await store.checkAndReserve({
      sessionId: "sess_race",
      optionVariant: "softer",
      isRetry: false,
      dailyCap: 10,
      now,
    });
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);

    await store.markOptionFailed({
      sessionId: "sess_race",
      optionVariant: "primary",
      now,
    });
    await store.markOptionFailed({
      sessionId: "sess_race",
      optionVariant: "softer",
      now,
    });

    // Fire 3 concurrent retry requests across both failed slots — exactly 1 succeeds
    const retries = await Promise.all([
      store.checkAndReserve({
        sessionId: "sess_race",
        optionVariant: "primary",
        isRetry: true,
        dailyCap: 10,
        now,
      }),
      store.checkAndReserve({
        sessionId: "sess_race",
        optionVariant: "softer",
        isRetry: true,
        dailyCap: 10,
        now,
      }),
      store.checkAndReserve({
        sessionId: "sess_race",
        optionVariant: "primary",
        isRetry: true,
        dailyCap: 10,
        now,
      }),
    ]);

    const allowed = retries.filter((r) => r.ok);
    const rejected = retries.filter((r) => !r.ok);
    expect(allowed).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    if (allowed[0]?.ok) {
      expect(allowed[0].usage.sessionCallsUsed).toBe(3);
      expect(allowed[0].usage.retriesUsed).toBe(1);
    }
  });

  it("isolates multiple sessions and expires session records after 24 hours", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const start = new Date("2026-12-24T00:00:00Z");
    const afterExpiry = new Date(start.getTime() + (SESSION_TTL_SECONDS + 10) * 1000);

    await store.checkAndReserve({
      sessionId: "sess_one",
      optionVariant: "primary",
      isRetry: false,
      dailyCap: 10,
      now: start,
    });
    const other = await store.getSessionSnapshot("sess_two", 10, start);
    expect(other.sessionCallsUsed).toBe(0);

    const expired = await store.getSessionSnapshot("sess_one", 10, afterExpiry);
    expect(expired.sessionCallsUsed).toBe(0);
    expect(expired.primaryStatus).toBe("none");
  });
});

describe("UpstashRedisQuotaStore", () => {
  const FAKE_URL = "https://fake-redis.upstash.io";
  const FAKE_TOKEN = "FAKE_UPSTASH_TOKEN_SECRET_12345";

  it("sends atomic EVAL with hashed keys, TTLs, bearer token, and zero PII/images", async () => {
    const rawSessionId = "super_secret_raw_cookie_token_value_123456";
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          result: ["OK", "1", "0", "1", "pending", "none"],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const store = new UpstashRedisQuotaStore({
      url: FAKE_URL,
      token: FAKE_TOKEN,
      fetchImpl: mockFetch,
    });

    expect(store.mode).toBe("upstash-redis");
    expect(store.isDurable).toBe(true);

    const res = await store.checkAndReserve({
      sessionId: rawSessionId,
      optionVariant: "primary",
      isRetry: false,
      dailyCap: 20,
      now: new Date("2026-12-24T10:00:00Z"),
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.usage.sessionCallsUsed).toBe(1);
      expect(res.usage.primaryStatus).toBe("pending");
    }

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).toBe(FAKE_URL);
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      `Bearer ${FAKE_TOKEN}`
    );

    const bodyStr = String(init?.body);
    // Raw session token must never be transmitted or stored as a Redis key
    expect(bodyStr).not.toContain(rawSessionId);
    const body = JSON.parse(bodyStr) as string[];
    expect(body[0]).toBe("EVAL");
    expect(body[2]).toBe("2");
    expect(body[3]).toBe(buildSessionRedisKey(rawSessionId));
    expect(body[4]).toBe(buildDailyRedisKey(new Date("2026-12-24T10:00:00Z")));
    expect(body).toContain(String(SESSION_TTL_SECONDS));
    expect(body).toContain(String(DAILY_TTL_SECONDS));
  });

  it("maps Redis connection failures, HTTP 500, and error payloads to safe 503 without leaking tokens", async () => {
    const netFail = new UpstashRedisQuotaStore({
      url: FAKE_URL,
      token: FAKE_TOKEN,
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new Error(`down ${FAKE_TOKEN}`)),
    });

    await expect(
      netFail.checkAndReserve({
        sessionId: "s_err",
        optionVariant: "primary",
        isRetry: false,
        dailyCap: 10,
      })
    ).rejects.toMatchObject({
      code: "storage_unavailable",
      httpStatus: 503,
    });

    const httpFail = new UpstashRedisQuotaStore({
      url: FAKE_URL,
      token: FAKE_TOKEN,
      fetchImpl: vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(`ERR ${FAKE_TOKEN}`, { status: 500 })),
    });
    await expect(httpFail.getSessionSnapshot("s_err", 10)).rejects.toMatchObject({
      code: "storage_unavailable",
      httpStatus: 503,
    });

    const redisErr = new UpstashRedisQuotaStore({
      url: FAKE_URL,
      token: FAKE_TOKEN,
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ error: `NOPERM ${FAKE_TOKEN}` }), {
          status: 200,
        })
      ),
    });
    try {
      await redisErr.getSessionSnapshot("s_err", 10);
      expect.fail("Expected QuotaStoreError");
    } catch (err) {
      expect(err instanceof Error ? err.message : "").not.toContain(FAKE_TOKEN);
    }
  });

  it("executes consent record/get/revoke and session-mint Lua calls using hashed keys and no PII", async () => {
    const rawSessionId = "raw_cookie_consent_session_value_99887766";
    const responses = [
      { result: "OK" },
      { result: ["1", "2026-12-v1", "1766570000000"] },
      { result: "OK" },
      { result: ["0", "", ""] },
      { result: 1 },
      { result: 0 },
    ];
    let idx = 0;
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async () => {
      const payload = responses[idx++];
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const store = new UpstashRedisQuotaStore({
      url: FAKE_URL,
      token: FAKE_TOKEN,
      fetchImpl: mockFetch,
    });
    const now = new Date("2026-12-24T12:00:00Z");

    await store.recordConsent({ sessionId: rawSessionId, version: "2026-12-v1", now });
    const granted = await store.getConsentStatus(rawSessionId);
    expect(granted).toEqual({
      granted: true,
      version: "2026-12-v1",
      grantedAtMs: 1766570000000,
    });

    await store.revokeConsent({ sessionId: rawSessionId, now });
    const revoked = await store.getConsentStatus(rawSessionId);
    expect(revoked).toEqual({
      granted: false,
      version: null,
      grantedAtMs: null,
    });

    expect(await store.checkSessionMintAllowance({ perMinuteCap: 120, now })).toBe(true);
    expect(await store.checkSessionMintAllowance({ perMinuteCap: 120, now })).toBe(false);

    for (const [, init] of mockFetch.mock.calls) {
      const sent = String(init?.body);
      expect(sent).not.toContain(rawSessionId);
      expect(sent).not.toContain(FAKE_TOKEN);
    }
    expect(mockFetch).toHaveBeenCalledTimes(6);
  });

  it("handles Upstash request timeout (AbortError) cleanly as 503 storage_unavailable", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          signal?.addEventListener("abort", () => {
            const err = new Error(`Aborted ${FAKE_TOKEN}`);
            err.name = "AbortError";
            reject(err);
          });
        })
    );

    const store = new UpstashRedisQuotaStore({
      url: FAKE_URL,
      token: FAKE_TOKEN,
      fetchImpl: mockFetch,
      timeoutMs: 25,
    });

    try {
      await store.checkAndReserve({
        sessionId: "sess_timeout",
        optionVariant: "primary",
        isRetry: false,
        dailyCap: 10,
      });
      expect.fail("Expected QuotaStoreError");
    } catch (err) {
      expect(err).toMatchObject({
        code: "storage_unavailable",
        httpStatus: 503,
      });
      expect(err instanceof Error ? err.message : "").not.toContain(FAKE_TOKEN);
    }
  });
});

describe("resolvePreviewQuotaStore configuration guards", () => {
  it("allows clearly labeled non-production memory store in local dev without Redis", () => {
    const resolved = resolvePreviewQuotaStore(
      { NODE_ENV: "development" },
      { liveProviderActive: false }
    );
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.store.mode).toBe("memory-dev");
      expect(resolved.store.isDurable).toBe(false);
    }
  });

  it("refuses to downgrade live production to in-memory storage when Redis is missing", () => {
    const status = getQuotaStoreConfigStatus(
      { NODE_ENV: "production" },
      { liveProviderActive: true }
    );
    expect(status.mode).toBe("unconfigured");
    expect(status.durableConfigured).toBe(false);

    const resolved = resolvePreviewQuotaStore(
      { NODE_ENV: "production" },
      { liveProviderActive: true }
    );
    expect(resolved.ok).toBe(false);
    if (!resolved.ok) {
      expect(resolved.error.code).toBe("storage_not_configured");
      expect(resolved.error.httpStatus).toBe(503);
    }
  });

  it("fails safely on partial Redis credentials or non-HTTPS production URL", () => {
    const partial = resolvePreviewQuotaStore(
      { NODE_ENV: "development", UPSTASH_REDIS_REST_URL: "https://x.upstash.io" },
      { liveProviderActive: false }
    );
    expect(partial.ok).toBe(false);

    const insecureProd = resolvePreviewQuotaStore(
      {
        NODE_ENV: "production",
        UPSTASH_REDIS_REST_URL: "http://x.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "tok",
      },
      { liveProviderActive: true }
    );
    expect(insecureProd.ok).toBe(false);

    const requiredFlag = resolvePreviewQuotaStore(
      { NODE_ENV: "development", REQUIRE_DURABLE_QUOTA: "true" },
      { liveProviderActive: false }
    );
    expect(requiredFlag.ok).toBe(false);
  });
});
