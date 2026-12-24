import { getConfiguredProviderName } from "@/lib/imageProvider/server";

export type ConfigCheckStatus = "ready" | "warning" | "error";

export interface ProductionConfigCheck {
  key: string;
  label: string;
  status: ConfigCheckStatus;
  summary: string;
}

export interface ProductionConfigReport {
  environment: "production" | "development" | "test";
  provider: "mock" | "gemini";
  readyForLiveProduction: boolean;
  missingRequiredForLive: string[];
  checks: ProductionConfigCheck[];
}

const SAFE_MODEL_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;
const PLACEHOLDER_VALUE_PATTERN = /^(your-|replace-|example|changeme|placeholder|<)/i;
const SUSPICIOUS_PUBLIC_SECRET_PATTERN =
  /^NEXT_PUBLIC_.*(SECRET|TOKEN|PRIVATE|API_KEY|GEMINI|UPSTASH|REDIS)/i;

function isNonPlaceholderSecret(value: string | undefined): boolean {
  const trimmed = value?.trim();
  if (!trimmed) return false;
  if (PLACEHOLDER_VALUE_PATTERN.test(trimmed)) return false;
  return true;
}

function isValidHttpsUrl(raw: string | undefined): boolean {
  const trimmed = raw?.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw?.trim()) return null;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return parsed;
}

/**
 * Validates production environment configuration WITHOUT ever returning,
 * formatting, or logging secret values.
 */
export function validateProductionConfig(
  env: Record<string, string | undefined> = process.env
): ProductionConfigReport {
  const nodeEnv = env.NODE_ENV;
  const environment: ProductionConfigReport["environment"] =
    nodeEnv === "production" ? "production" : nodeEnv === "test" ? "test" : "development";
  const isProd = environment === "production";
  const provider = getConfiguredProviderName(env);
  const checks: ProductionConfigCheck[] = [];
  const missingRequiredForLive: string[] = [];

  // 1. Upstash Redis URL
  const redisUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  if (!redisUrl) {
    missingRequiredForLive.push("UPSTASH_REDIS_REST_URL");
    checks.push({
      key: "UPSTASH_REDIS_REST_URL",
      label: "Upstash Redis REST URL",
      status: isProd && provider === "gemini" ? "error" : "warning",
      summary: "Not set. Required for durable distributed quota storage in production.",
    });
  } else if (!isValidHttpsUrl(redisUrl)) {
    missingRequiredForLive.push("UPSTASH_REDIS_REST_URL");
    checks.push({
      key: "UPSTASH_REDIS_REST_URL",
      label: "Upstash Redis REST URL",
      status: "error",
      summary: "Must be a valid HTTPS URL (e.g., Upstash REST endpoint).",
    });
  } else {
    checks.push({
      key: "UPSTASH_REDIS_REST_URL",
      label: "Upstash Redis REST URL",
      status: "ready",
      summary: "Configured with an HTTPS endpoint.",
    });
  }

  // 2. Upstash Redis Token
  const redisToken = env.UPSTASH_REDIS_REST_TOKEN;
  if (!isNonPlaceholderSecret(redisToken)) {
    missingRequiredForLive.push("UPSTASH_REDIS_REST_TOKEN");
    checks.push({
      key: "UPSTASH_REDIS_REST_TOKEN",
      label: "Upstash Redis REST Token",
      status: isProd && provider === "gemini" ? "error" : "warning",
      summary:
        "Not configured (missing or placeholder). Required for durable quota storage.",
    });
  } else {
    checks.push({
      key: "UPSTASH_REDIS_REST_TOKEN",
      label: "Upstash Redis REST Token",
      status: "ready",
      summary: "Configured (value redacted).",
    });
  }

  // 3. Session signing secret
  const sessionSecret = env.SESSION_SECRET?.trim();
  if (!isNonPlaceholderSecret(sessionSecret) || (sessionSecret?.length ?? 0) < 16) {
    missingRequiredForLive.push("SESSION_SECRET");
    checks.push({
      key: "SESSION_SECRET",
      label: "Session Signing Secret",
      status: isProd && provider === "gemini" ? "error" : "warning",
      summary:
        "Missing, placeholder, or shorter than 16 characters. Set 32+ random bytes in production.",
    });
  } else if ((sessionSecret?.length ?? 0) < 32) {
    checks.push({
      key: "SESSION_SECRET",
      label: "Session Signing Secret",
      status: "warning",
      summary: "Configured (>= 16 chars), but 32+ random characters are recommended.",
    });
  } else {
    checks.push({
      key: "SESSION_SECRET",
      label: "Session Signing Secret",
      status: "ready",
      summary: "Configured with recommended length (value redacted).",
    });
  }

  // 4. Image provider & Gemini API key
  const geminiKey = env.GEMINI_API_KEY;
  if (provider === "gemini") {
    if (!isNonPlaceholderSecret(geminiKey)) {
      missingRequiredForLive.push("GEMINI_API_KEY");
      checks.push({
        key: "GEMINI_API_KEY",
        label: "Gemini API Key",
        status: "error",
        summary: "IMAGE_PROVIDER=gemini requires a valid server-only GEMINI_API_KEY.",
      });
    } else {
      checks.push({
        key: "GEMINI_API_KEY",
        label: "Gemini API Key",
        status: "ready",
        summary: "Configured server-side (value redacted).",
      });
    }
  } else {
    checks.push({
      key: "IMAGE_PROVIDER",
      label: "Image Provider Mode",
      status: "ready",
      summary: "Running safely in mock mode (photos remain on-device).",
    });
  }

  // 5. Gemini model identifier safety
  const rawModel = env.GEMINI_IMAGE_MODEL?.trim();
  if (rawModel && !SAFE_MODEL_ID_PATTERN.test(rawModel)) {
    checks.push({
      key: "GEMINI_IMAGE_MODEL",
      label: "Gemini Model Identifier",
      status: "warning",
      summary: "Contains unexpected characters; runtime falls back to default model ID.",
    });
  } else {
    checks.push({
      key: "GEMINI_IMAGE_MODEL",
      label: "Gemini Model Identifier",
      status: "ready",
      summary: rawModel
        ? "Configured with safe characters."
        : "Using default model identifier.",
    });
  }

  // 6. Canonical origin check
  const appOrigin = env.APP_ORIGIN?.trim();
  const vercelUrl = env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || env.VERCEL_URL?.trim();
  if (appOrigin && !isValidHttpsUrl(appOrigin) && isProd) {
    checks.push({
      key: "APP_ORIGIN",
      label: "Canonical Application Origin",
      status: "warning",
      summary: "APP_ORIGIN should be an HTTPS origin in production.",
    });
  } else if (appOrigin || vercelUrl) {
    checks.push({
      key: "APP_ORIGIN",
      label: "Canonical Application Origin",
      status: "ready",
      summary: "Origin configuration present for CSRF/same-origin checks.",
    });
  } else {
    checks.push({
      key: "APP_ORIGIN",
      label: "Canonical Application Origin",
      status: isProd ? "warning" : "ready",
      summary: isProd
        ? "Set APP_ORIGIN to your canonical HTTPS domain alongside Vercel URLs."
        : "Using request host origin for local development.",
    });
  }

  // 7. Numeric guardrail sanity checks
  const dailyCap = env.PREVIEW_DAILY_CAP;
  if (dailyCap && parsePositiveInt(dailyCap) === null) {
    checks.push({
      key: "PREVIEW_DAILY_CAP",
      label: "Daily Preview Cap",
      status: "warning",
      summary: "Invalid positive integer; runtime falls back to safe default (20).",
    });
  }

  const mintCap = env.SESSION_CREATE_PER_MIN_CAP;
  if (mintCap && parsePositiveInt(mintCap) === null) {
    checks.push({
      key: "SESSION_CREATE_PER_MIN_CAP",
      label: "Session Creation Per-Minute Cap",
      status: "warning",
      summary: "Invalid positive integer; runtime falls back to safe default (120).",
    });
  }

  // 8. Defense-in-depth check against accidental NEXT_PUBLIC_ secret naming
  const suspiciousPublicKeys = Object.keys(env).filter((name) => {
    if (!env[name]?.trim()) return false;
    return SUSPICIOUS_PUBLIC_SECRET_PATTERN.test(name);
  });
  if (suspiciousPublicKeys.length > 0) {
    checks.push({
      key: "NEXT_PUBLIC_SECRETS",
      label: "Public Env Prefix Safety",
      status: "error",
      summary: `Found ${suspiciousPublicKeys.length} secret-like variable name(s) using the NEXT_PUBLIC_ prefix. Rename to server-only env vars.`,
    });
  } else {
    checks.push({
      key: "NEXT_PUBLIC_SECRETS",
      label: "Public Env Prefix Safety",
      status: "ready",
      summary: "No secret-like variable names use the NEXT_PUBLIC_ prefix.",
    });
  }

  const hasErrors = checks.some((check) => check.status === "error");
  const readyForLiveProduction =
    missingRequiredForLive.length === 0 && !hasErrors && provider === "gemini";

  return {
    environment,
    provider,
    readyForLiveProduction,
    missingRequiredForLive,
    checks,
  };
}
