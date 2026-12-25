import { describe, expect, it } from "vitest";
import { handleHealthGet } from "@/lib/healthHandler";

describe("GET /api/health handler", () => {
  it("reports ok in mock development mode with no-store headers", async () => {
    const res = handleHealthGet({ NODE_ENV: "development" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, private, max-age=0");
    expect(res.headers.get("pragma")).toBe("no-cache");

    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.imageProvider).toBe("mock");
    expect(json.liveProviderConfigured).toBe(false);
    expect(json.quotaStoreMode).toBe("memory-dev");
    expect(json.durableQuotaConfigured).toBe(false);
    expect(json.liveConfigValid).toBe(false);
  });

  it("reports degraded when live Gemini is enabled in production without Redis/session secret", async () => {
    const fakeKey = "FAKE_GEMINI_HEALTH_SECRET_12345";
    const res = await handleHealthGet({
      NODE_ENV: "production",
      IMAGE_PROVIDER: "gemini",
      GEMINI_API_KEY: fakeKey,
    });

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(fakeKey);

    const json = JSON.parse(text);
    expect(json.status).toBe("degraded");
    expect(json.liveProviderConfigured).toBe(true);
    expect(json.quotaStoreMode).toBe("unconfigured");
    expect(json.liveConfigValid).toBe(false);
  });

  it("reports ok and liveConfigValid=true without leaking any secrets or URLs", async () => {
    const env = {
      NODE_ENV: "production",
      IMAGE_PROVIDER: "gemini",
      GEMINI_API_KEY: "FAKE_KEY_987654",
      UPSTASH_REDIS_REST_URL: "https://private-db.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "FAKE_UPSTASH_TOK_987654",
      SESSION_SECRET: "s".repeat(40),
      APP_ORIGIN: "https://staging.beardbrief.example",
    };

    const res = await handleHealthGet(env);
    expect(res.status).toBe(200);
    const text = await res.text();

    expect(text).not.toContain(env.GEMINI_API_KEY);
    expect(text).not.toContain(env.UPSTASH_REDIS_REST_URL);
    expect(text).not.toContain(env.UPSTASH_REDIS_REST_TOKEN);
    expect(text).not.toContain(env.SESSION_SECRET);

    const json = JSON.parse(text);
    expect(json.status).toBe("ok");
    expect(json.quotaStoreMode).toBe("upstash-redis");
    expect(json.durableQuotaConfigured).toBe(true);
    expect(json.sessionSigningConfigured).toBe(true);
    expect(json.liveConfigValid).toBe(true);
  });
});
