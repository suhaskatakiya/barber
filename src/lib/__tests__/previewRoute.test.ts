import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { handleConsentPost } from "@/lib/consentHandler";
import { DEFAULT_PREFERENCES } from "@/lib/brief";
import {
  DEFAULT_GEMINI_IMAGE_MODEL,
  getGeminiModelFromEnv,
  MAX_OUTPUT_IMAGE_BYTES,
} from "@/lib/imageProvider/gemini";
import { getConfiguredProviderName } from "@/lib/imageProvider/server";
import { MAX_JSON_BODY_BYTES } from "@/lib/previewGuards";
import { handlePreviewPost } from "@/lib/previewHandler";
import { InMemoryPreviewQuotaStore } from "@/lib/previewQuotaStore";
import { handleSessionGet } from "@/lib/sessionHandler";

const FAKE_SECRET = "TEST_FAKE_GEMINI_KEY_987654321";
const TEST_ORIGIN = "http://127.0.0.1:3000";
const REAL_JPEG_BUF = await sharp({
  create: { width: 600, height: 800, channels: 3, background: { r: 70, g: 90, b: 80 } },
})
  .jpeg({ quality: 80 })
  .toBuffer();
const REAL_PNG_BUF = await sharp({
  create: { width: 600, height: 800, channels: 3, background: { r: 80, g: 100, b: 90 } },
})
  .png()
  .toBuffer();
const FRONT_DATA_URL = `data:image/jpeg;base64,${REAL_JPEG_BUF.toString("base64")}`;
const EDITED_B64 = REAL_PNG_BUF.toString("base64");

function makeRequest(body: unknown, cookie?: string): Request {
  return new Request(`${TEST_ORIGIN}/api/preview`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: TEST_ORIGIN,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function grantConsentCookie(
  store: InMemoryPreviewQuotaStore,
  env: Record<string, string | undefined> = {}
): Promise<string> {
  const res = await handleConsentPost(
    new Request(`${TEST_ORIGIN}/api/consent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: TEST_ORIGIN,
      },
      body: JSON.stringify({ isAdult18Plus: true, briefOnlyConsent: true }),
    }),
    { env, quotaStore: store }
  );
  if (res.status !== 200) {
    throw new Error(`Expected consent grant 200, got ${res.status}`);
  }
  return extractCookiePair(res);
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    consent: { isAdult18Plus: true, briefOnlyConsent: true },
    optionVariant: "primary",
    isRetry: false,
    frontPhoto: { dataUrl: FRONT_DATA_URL, width: 600, height: 800 },
    preferences: { ...DEFAULT_PREFERENCES },
    ...overrides,
  };
}

function extractCookiePair(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) throw new Error("Expected Set-Cookie header");
  return setCookie.split(";")[0];
}

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("POST /api/preview route", () => {
  it("falls back to mock provider safely when no API key is configured", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const env = { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: "" };
    const cookie = await grantConsentCookie(store, env);
    const res = await handlePreviewPost(makeRequest(validBody(), cookie), {
      env,
      quotaStore: store,
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.provider).toBe("mock");
    expect(json.option.source).toBe("mock");
    expect(json.option.illustrativeLabel).toBe("Illustrative preview");
    expect(json.option.frontImageUrl).toBe(FRONT_DATA_URL);
    expect(json.usage.sessionCallsUsed).toBe(0);
  });

  it("fails safely with 503 when live Gemini is enabled in production without Upstash Redis", async () => {
    const mockFetch = vi.fn<typeof fetch>();
    const res = await handlePreviewPost(makeRequest(validBody()), {
      env: {
        NODE_ENV: "production",
        IMAGE_PROVIDER: "gemini",
        GEMINI_API_KEY: FAKE_SECRET,
      },
      fetchImpl: mockFetch,
    });

    expect(res.status).toBe(503);
    expect(mockFetch).not.toHaveBeenCalled();
    const json = await res.json();
    expect(json.error.code).toBe("storage_not_configured");
    expect(JSON.stringify(json)).not.toContain(FAKE_SECRET);
  });

  it("calls Gemini REST endpoint with header key, store:false, 1K imageConfig, and front photo only", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const env = {
      IMAGE_PROVIDER: "gemini",
      GEMINI_API_KEY: FAKE_SECRET,
      GEMINI_IMAGE_MODEL: "gemini-nano-banana-2.1",
      PREVIEW_DAILY_CAP: "5",
    };
    const cookie = await grantConsentCookie(store, env);
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: EDITED_B64,
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await handlePreviewPost(makeRequest(validBody(), cookie), {
      env,
      quotaStore: store,
      fetchImpl: mockFetch,
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, private, max-age=0");
    expect(res.headers.get("pragma")).toBe("no-cache");
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).toContain("models/gemini-nano-banana-2.1:generateContent");
    expect(String(url)).not.toContain(FAKE_SECRET);
    const headers = init?.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe(FAKE_SECRET);

    const sentBody = JSON.parse(String(init?.body));
    expect(sentBody.store).toBe(false);
    expect(sentBody.systemInstruction?.parts?.[0]?.text).toContain(
      "Edit ONLY the facial hair"
    );
    expect(sentBody.generationConfig.responseModalities).toEqual(["IMAGE"]);
    expect(sentBody.generationConfig.imageConfig).toEqual({
      aspectRatio: "3:4",
      imageSize: "1K",
    });
    const parts = sentBody.contents[0].parts;
    const imageParts = parts.filter((p: Record<string, unknown>) => "inlineData" in p);
    expect(imageParts).toHaveLength(1);

    const rawResponseText = await res.text();
    expect(rawResponseText).not.toContain(FAKE_SECRET);

    const json = JSON.parse(rawResponseText);
    expect(json.provider).toBe("gemini");
    expect(json.option.source).toBe("remote");
    expect(json.option.illustrativeLabel).toBe("Illustrative preview");
    expect(json.option.frontImageUrl).toBe(`data:image/png;base64,${EDITED_B64}`);
    expect(json.usage.sessionCallsUsed).toBe(1);
    expect(json.usage.maxSessionCalls).toBe(3);
  });

  it("ignores client-supplied body.sessionId so rotating it cannot reset preview quota", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const env = { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET };
    const successFetch = vi.fn<typeof fetch>().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: "STOP",
                content: {
                  parts: [{ inlineData: { mimeType: "image/png", data: EDITED_B64 } }],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
    );

    const cookie = await grantConsentCookie(store, env);
    const first = await handlePreviewPost(
      makeRequest(
        validBody({ sessionId: "client_id_1", optionVariant: "primary" }),
        cookie
      ),
      { env, quotaStore: store, fetchImpl: successFetch }
    );
    expect(first.status).toBe(200);

    const second = await handlePreviewPost(
      makeRequest(
        validBody({ sessionId: "client_id_2", optionVariant: "softer" }),
        cookie
      ),
      { env, quotaStore: store, fetchImpl: successFetch }
    );
    expect(second.status).toBe(200);

    // Changing body.sessionId again with the same cookie must NOT grant a fresh quota!
    const bypassAttempt = await handlePreviewPost(
      makeRequest(
        validBody({ sessionId: "client_id_9999", optionVariant: "primary" }),
        cookie
      ),
      { env, quotaStore: store, fetchImpl: successFetch }
    );
    expect(bypassAttempt.status).toBe(409);
    expect(successFetch).toHaveBeenCalledTimes(2);
  });

  it("handles 30s timeout cleanly without exposing secrets or scores", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const env = { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET };
    const cookie = await grantConsentCookie(store, env);
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    const mockFetch = vi.fn<typeof fetch>().mockRejectedValue(abortErr);

    const res = await handlePreviewPost(makeRequest(validBody(), cookie), {
      env,
      quotaStore: store,
      fetchImpl: mockFetch,
    });

    expect(res.status).toBe(504);
    const text = await res.text();
    expect(text).not.toContain(FAKE_SECRET);
    const json = JSON.parse(text);
    expect(json.error.code).toBe("timeout");
    expect(json.error.message.toLowerCase()).toContain("timed out");
    expect(text.toLowerCase()).not.toMatch(/score|rating|attractive/);
  });

  it("handles provider HTTP errors cleanly without leaking keys", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const env = { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET };
    const cookie = await grantConsentCookie(store, env);
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: `bad ${FAKE_SECRET}` } }), {
        status: 500,
      })
    );

    const res = await handlePreviewPost(makeRequest(validBody(), cookie), {
      env,
      quotaStore: store,
      fetchImpl: mockFetch,
    });

    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).not.toContain(FAKE_SECRET);
    const json = JSON.parse(text);
    expect(json.error.code).toBe("provider_error");
  });

  it("handles safety-blocked and empty responses cleanly", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const env = { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET };
    const cookie = await grantConsentCookie(store, env);

    const blockedFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ finishReason: "IMAGE_SAFETY", content: { parts: [] } }],
        }),
        { status: 200 }
      )
    );

    const blockedRes = await handlePreviewPost(makeRequest(validBody(), cookie), {
      env,
      quotaStore: store,
      fetchImpl: blockedFetch,
    });
    expect(blockedRes.status).toBe(502);
    expect((await blockedRes.json()).error.code).toBe("blocked");

    const emptyFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ finishReason: "NO_IMAGE", content: { parts: [] } }],
        }),
        { status: 200 }
      )
    );

    const emptyRes = await handlePreviewPost(
      makeRequest(validBody({ optionVariant: "softer" }), cookie),
      {
        env,
        quotaStore: store,
        fetchImpl: emptyFetch,
      }
    );
    expect(emptyRes.status).toBe(502);
    expect((await emptyRes.json()).error.code).toBe("empty_result");
  });

  it("enforces 2 initial failed calls + 1 successful retry, rejecting a second retry with 429", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const env = { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET };

    const failFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({}), { status: 503 }));

    const sessionRes = await handleSessionGet(
      new Request(`${TEST_ORIGIN}/api/session`, { method: "GET" }),
      { env, quotaStore: store }
    );
    const cookie = extractCookiePair(sessionRes);
    const consentRes = await handleConsentPost(
      new Request(`${TEST_ORIGIN}/api/consent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: TEST_ORIGIN,
          Cookie: cookie,
        },
        body: JSON.stringify({ isAdult18Plus: true, briefOnlyConsent: true }),
      }),
      { env, quotaStore: store }
    );
    expect(consentRes.status).toBe(200);

    const [resA, resB] = await Promise.all([
      handlePreviewPost(makeRequest(validBody({ optionVariant: "primary" }), cookie), {
        env,
        quotaStore: store,
        fetchImpl: failFetch,
      }),
      handlePreviewPost(makeRequest(validBody({ optionVariant: "softer" }), cookie), {
        env,
        quotaStore: store,
        fetchImpl: failFetch,
      }),
    ]);

    expect(resA.status).toBe(502);
    expect(resB.status).toBe(502);

    const successFetch = vi.fn<typeof fetch>().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: "STOP",
                content: {
                  parts: [{ inlineData: { mimeType: "image/png", data: EDITED_B64 } }],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
    );

    const [retry1, retry2] = await Promise.all([
      handlePreviewPost(
        makeRequest(validBody({ optionVariant: "primary", isRetry: true }), cookie),
        { env, quotaStore: store, fetchImpl: successFetch }
      ),
      handlePreviewPost(
        makeRequest(validBody({ optionVariant: "softer", isRetry: true }), cookie),
        { env, quotaStore: store, fetchImpl: successFetch }
      ),
    ]);

    const statuses = [retry1.status, retry2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 429]);

    const blockedBody = retry1.status === 429 ? await retry1.json() : await retry2.json();
    expect(blockedBody.error.code).toBe("session_cap_exceeded");
    expect(blockedBody.usage.sessionCallsUsed).toBe(3);
    expect(blockedBody.usage.retriesRemaining).toBe(0);
    expect(failFetch).toHaveBeenCalledTimes(2);
    expect(successFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects oversized raw request bodies with 413 before JSON parsing", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const res = await handlePreviewPost(
      new Request("http://127.0.0.1:3000/api/preview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(MAX_JSON_BODY_BYTES + 1024),
        },
        body: "{}",
      }),
      { env: { IMAGE_PROVIDER: "mock" }, quotaStore: store }
    );

    expect(res.status).toBe(413);
    expect(res.headers.get("cache-control")).toBe("no-store, private, max-age=0");
    expect((await res.json()).error.code).toBe("image_too_large");
  });

  it("rejects non-JSON Content-Type submissions with 415 and non-object JSON with 400", async () => {
    const store = new InMemoryPreviewQuotaStore();

    const wrongType = await handlePreviewPost(
      new Request("http://127.0.0.1:3000/api/preview", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: "{}",
      }),
      { env: { IMAGE_PROVIDER: "mock" }, quotaStore: store }
    );
    expect(wrongType.status).toBe(415);
    expect(wrongType.headers.get("cache-control")).toBe("no-store, private, max-age=0");

    const arrayBody = await handlePreviewPost(
      new Request("http://127.0.0.1:3000/api/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "[]",
      }),
      { env: { IMAGE_PROVIDER: "mock" }, quotaStore: store }
    );
    expect(arrayBody.status).toBe(400);
  });

  it("falls back safely when GEMINI_IMAGE_MODEL contains unsafe characters", () => {
    expect(getGeminiModelFromEnv({ GEMINI_IMAGE_MODEL: "../evil?x=1" })).toBe(
      DEFAULT_GEMINI_IMAGE_MODEL
    );
    expect(getGeminiModelFromEnv({ GEMINI_IMAGE_MODEL: "gemini-nano-banana-2.1" })).toBe(
      "gemini-nano-banana-2.1"
    );
  });

  it("rejects oversized upstream Gemini output payloads before allocating Buffer", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const env = { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET };
    const cookie = await grantConsentCookie(store, env);
    const hugeBase64 = "A".repeat(Math.ceil((MAX_OUTPUT_IMAGE_BYTES * 4) / 3) + 64);
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [{ inlineData: { mimeType: "image/png", data: hugeBase64 } }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await handlePreviewPost(makeRequest(validBody(), cookie), {
      env,
      quotaStore: store,
      fetchImpl: mockFetch,
    });
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe("provider_error");
  });

  it("never references GEMINI_API_KEY or UPSTASH secrets in client-side source files", () => {
    const srcRoot = path.join(process.cwd(), "src");
    const files = collectFiles(srcRoot);
    const serverOnlyPaths = [
      path.join("src", "app", "api"),
      path.join("src", "lib", "previewHandler.ts"),
      path.join("src", "lib", "healthHandler.ts"),
      path.join("src", "lib", "imageDecodeServer.ts"),
      path.join("src", "lib", "consentHandler.ts"),
      path.join("src", "lib", "sessionHandler.ts"),
      path.join("src", "lib", "requestSecurity.ts"),
      path.join("src", "lib", "previewQuotaStore.ts"),
      path.join("src", "lib", "productionConfig.ts"),
      path.join("src", "lib", "sessionCookie.ts"),
      path.join("src", "lib", "imageProvider", "server.ts"),
      path.join("src", "lib", "imageProvider", "gemini.ts"),
      path.join("src", "lib", "__tests__"),
    ];

    for (const filePath of files) {
      const relative = path.relative(process.cwd(), filePath);
      const isServerFile = serverOnlyPaths.some((prefix) => relative.startsWith(prefix));
      if (isServerFile) continue;

      const content = fs.readFileSync(filePath, "utf8");
      expect(content, `${relative} must not reference GEMINI_API_KEY`).not.toContain(
        "GEMINI_API_KEY"
      );
      expect(content, `${relative} must not expose NEXT_PUBLIC_GEMINI`).not.toContain(
        "NEXT_PUBLIC_GEMINI"
      );
      expect(
        content,
        `${relative} must not reference UPSTASH_REDIS_REST_TOKEN`
      ).not.toContain("UPSTASH_REDIS_REST_TOKEN");
      expect(content, `${relative} must not reference SESSION_SECRET`).not.toContain(
        "SESSION_SECRET"
      );
      expect(
        content,
        `${relative} must not reference NEXT_PUBLIC_IMAGE_PROVIDER`
      ).not.toContain("NEXT_PUBLIC_IMAGE_PROVIDER");
    }
  });

  it("ignores legacy NEXT_PUBLIC_IMAGE_PROVIDER and selects provider exclusively server-side", () => {
    expect(
      getConfiguredProviderName({
        NEXT_PUBLIC_IMAGE_PROVIDER: "gemini",
        GEMINI_API_KEY: FAKE_SECRET,
      })
    ).toBe("mock");
    expect(
      getConfiguredProviderName({
        IMAGE_PROVIDER: "gemini",
        GEMINI_API_KEY: FAKE_SECRET,
      })
    ).toBe("gemini");
  });

  it("rejects header-only fake JPEG bytes on POST /api/preview before calling Gemini", async () => {
    const store = new InMemoryPreviewQuotaStore();
    const env = { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET };
    const cookie = await grantConsentCookie(store, env);
    const mockFetch = vi.fn<typeof fetch>();
    const fakeHeaderOnly = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x03,
      0x20, 0x02, 0x58, 0x03, 0x01, 0x22, 0x00, 0xff, 0xd9,
    ]);

    const res = await handlePreviewPost(
      makeRequest(
        validBody({
          frontPhoto: {
            dataUrl: `data:image/jpeg;base64,${fakeHeaderOnly.toString("base64")}`,
          },
        }),
        cookie
      ),
      { env, quotaStore: store, fetchImpl: mockFetch }
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_image_type");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
