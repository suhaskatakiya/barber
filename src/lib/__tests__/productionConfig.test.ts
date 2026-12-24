import { describe, expect, it } from "vitest";
import { validateProductionConfig } from "@/lib/productionConfig";

describe("validateProductionConfig", () => {
  it("reports missing required variables for live production without leaking values", () => {
    const fakeSecret = "super_secret_should_never_appear_123456";
    const report = validateProductionConfig({
      NODE_ENV: "production",
      IMAGE_PROVIDER: "gemini",
      GEMINI_API_KEY: fakeSecret,
    });

    expect(report.readyForLiveProduction).toBe(false);
    expect(report.missingRequiredForLive).toContain("UPSTASH_REDIS_REST_URL");
    expect(report.missingRequiredForLive).toContain("UPSTASH_REDIS_REST_TOKEN");
    expect(report.missingRequiredForLive).toContain("SESSION_SECRET");

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain(fakeSecret);
  });

  it("rejects non-HTTPS Redis URLs, placeholder tokens, and short SESSION_SECRET", () => {
    const report = validateProductionConfig({
      NODE_ENV: "production",
      IMAGE_PROVIDER: "gemini",
      GEMINI_API_KEY: "real-looking-gemini-key-value",
      UPSTASH_REDIS_REST_URL: "http://insecure.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "your-upstash-rest-token",
      SESSION_SECRET: "too-short",
    });

    expect(report.readyForLiveProduction).toBe(false);
    expect(report.missingRequiredForLive).toContain("UPSTASH_REDIS_REST_URL");
    expect(report.missingRequiredForLive).toContain("UPSTASH_REDIS_REST_TOKEN");
    expect(report.missingRequiredForLive).toContain("SESSION_SECRET");
  });

  it("marks a fully configured live production environment ready without exposing secrets", () => {
    const env = {
      NODE_ENV: "production",
      IMAGE_PROVIDER: "gemini",
      GEMINI_API_KEY: "fake-live-gemini-key-abc123",
      UPSTASH_REDIS_REST_URL: "https://example-db.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "fake-upstash-token-xyz789",
      SESSION_SECRET: "a".repeat(48),
      APP_ORIGIN: "https://beardbrief.example",
    };

    const report = validateProductionConfig(env);
    expect(report.readyForLiveProduction).toBe(true);
    expect(report.missingRequiredForLive).toEqual([]);

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain(env.GEMINI_API_KEY);
    expect(serialized).not.toContain(env.UPSTASH_REDIS_REST_TOKEN);
    expect(serialized).not.toContain(env.SESSION_SECRET);
  });

  it("flags secret-like NEXT_PUBLIC_ variable names as errors", () => {
    const report = validateProductionConfig({
      NODE_ENV: "production",
      IMAGE_PROVIDER: "mock",
      NEXT_PUBLIC_GEMINI_API_KEY: "oops-public-value",
    });

    const flag = report.checks.find((c) => c.key === "NEXT_PUBLIC_SECRETS");
    expect(flag?.status).toBe("error");
    expect(JSON.stringify(report)).not.toContain("oops-public-value");
  });

  it("reports mock mode cleanly in local development", () => {
    const report = validateProductionConfig({ NODE_ENV: "development" });
    expect(report.environment).toBe("development");
    expect(report.provider).toBe("mock");
    expect(report.readyForLiveProduction).toBe(false);
  });
});
