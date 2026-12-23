import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { handlePreviewPost } from "@/lib/previewHandler";
import { DEFAULT_PREFERENCES } from "@/lib/brief";
import { PreviewGuardStore } from "@/lib/previewGuards";

const FAKE_SECRET = "TEST_FAKE_GEMINI_KEY_987654321";
const FRONT_DATA_URL = `data:image/jpeg;base64,${Buffer.from("front-jpeg-content").toString("base64")}`;
const EDITED_B64 = Buffer.from("edited-png-content").toString("base64");

function makeRequest(body: unknown): Request {
  return new Request("http://127.0.0.1:3000/api/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: "sess_route_1",
    consent: { isAdult18Plus: true, briefOnlyConsent: true },
    optionVariant: "primary",
    isRetry: false,
    frontPhoto: { dataUrl: FRONT_DATA_URL, width: 600, height: 800 },
    preferences: { ...DEFAULT_PREFERENCES },
    ...overrides,
  };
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
    const store = new PreviewGuardStore();
    const res = await handlePreviewPost(makeRequest(validBody()), {
      env: { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: "" },
      guardStore: store,
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.provider).toBe("mock");
    expect(json.option.source).toBe("mock");
    expect(json.option.illustrativeLabel).toBe("Illustrative preview");
    expect(json.option.frontImageUrl).toBe(FRONT_DATA_URL);
    // Mock calls do not consume the real-provider cap
    expect(json.usage.sessionCallsUsed).toBe(0);
  });

  it("calls Gemini REST endpoint with header key, 1K imageConfig, and front photo only", async () => {
    const store = new PreviewGuardStore();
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

    const res = await handlePreviewPost(makeRequest(validBody()), {
      env: {
        IMAGE_PROVIDER: "gemini",
        GEMINI_API_KEY: FAKE_SECRET,
        GEMINI_IMAGE_MODEL: "gemini-nano-banana-2.1",
        PREVIEW_DAILY_CAP: "5",
      },
      guardStore: store,
      fetchImpl: mockFetch,
    });

    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).toContain("models/gemini-nano-banana-2.1:generateContent");
    // API key must travel in header, never in URL query string
    expect(String(url)).not.toContain(FAKE_SECRET);
    const headers = init?.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe(FAKE_SECRET);

    const sentBody = JSON.parse(String(init?.body));
    expect(sentBody.generationConfig.responseModalities).toEqual(["IMAGE"]);
    expect(sentBody.generationConfig.imageConfig).toEqual({
      aspectRatio: "3:4",
      imageSize: "1K",
    });
    // Exactly one inline image part (front photo only — no 45° reference sent)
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

  it("handles 30s timeout cleanly without exposing secrets or scores", async () => {
    const store = new PreviewGuardStore();
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    const mockFetch = vi.fn<typeof fetch>().mockRejectedValue(abortErr);

    const res = await handlePreviewPost(makeRequest(validBody()), {
      env: { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET },
      guardStore: store,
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
    const store = new PreviewGuardStore();
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: `bad ${FAKE_SECRET}` } }), {
        status: 500,
      })
    );

    const res = await handlePreviewPost(makeRequest(validBody()), {
      env: { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET },
      guardStore: store,
      fetchImpl: mockFetch,
    });

    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).not.toContain(FAKE_SECRET);
    const json = JSON.parse(text);
    expect(json.error.code).toBe("provider_error");
  });

  it("handles safety-blocked and empty responses cleanly", async () => {
    const store = new PreviewGuardStore();

    const blockedFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ finishReason: "IMAGE_SAFETY", content: { parts: [] } }],
        }),
        { status: 200 }
      )
    );

    const blockedRes = await handlePreviewPost(
      makeRequest(validBody({ sessionId: "sess_blocked" })),
      {
        env: { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET },
        guardStore: store,
        fetchImpl: blockedFetch,
      }
    );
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
      makeRequest(validBody({ sessionId: "sess_empty" })),
      {
        env: { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET },
        guardStore: store,
        fetchImpl: emptyFetch,
      }
    );
    expect(emptyRes.status).toBe(502);
    expect((await emptyRes.json()).error.code).toBe("empty_result");
  });

  it("enforces 2 initial failed calls + 1 successful retry, rejecting a second retry with 429", async () => {
    const store = new PreviewGuardStore();
    const env = { IMAGE_PROVIDER: "gemini", GEMINI_API_KEY: FAKE_SECRET };

    const failFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({}), { status: 503 }));

    const [resA, resB] = await Promise.all([
      handlePreviewPost(
        makeRequest(
          validBody({ sessionId: "sess_retry_once", optionVariant: "primary" })
        ),
        { env, guardStore: store, fetchImpl: failFetch }
      ),
      handlePreviewPost(
        makeRequest(validBody({ sessionId: "sess_retry_once", optionVariant: "softer" })),
        { env, guardStore: store, fetchImpl: failFetch }
      ),
    ]);

    expect(resA.status).toBe(502);
    expect(resB.status).toBe(502);

    const successFetch = vi.fn<typeof fetch>().mockResolvedValue(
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
        makeRequest(
          validBody({
            sessionId: "sess_retry_once",
            optionVariant: "primary",
            isRetry: true,
          })
        ),
        { env, guardStore: store, fetchImpl: successFetch }
      ),
      handlePreviewPost(
        makeRequest(
          validBody({
            sessionId: "sess_retry_once",
            optionVariant: "softer",
            isRetry: true,
          })
        ),
        { env, guardStore: store, fetchImpl: successFetch }
      ),
    ]);

    const statuses = [retry1.status, retry2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 429]);

    const blockedBody = retry1.status === 429 ? await retry1.json() : await retry2.json();
    expect(blockedBody.error.code).toBe("session_cap_exceeded");
    expect(blockedBody.usage.sessionCallsUsed).toBe(3);
    expect(blockedBody.usage.retriesRemaining).toBe(0);
    // Underlying Gemini endpoint was called exactly 3 times (2 initial + 1 retry).
    expect(failFetch).toHaveBeenCalledTimes(2);
    expect(successFetch).toHaveBeenCalledTimes(1);
  });

  it("never references GEMINI_API_KEY in client components or client-side modules", () => {
    const srcRoot = path.join(process.cwd(), "src");
    const files = collectFiles(srcRoot);
    const serverOnlyPaths = [
      path.join("src", "app", "api"),
      path.join("src", "lib", "previewHandler.ts"),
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
    }
  });
});
