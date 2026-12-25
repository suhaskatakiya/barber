import { NextResponse } from "next/server";
import { BRAND_NAME } from "@/config/brand";
import {
  getConfiguredProviderName,
  isLiveProviderConfigured,
} from "@/lib/imageProvider/server";
import { getQuotaStoreConfigStatus } from "@/lib/previewQuotaStore";
import { validateProductionConfig } from "@/lib/productionConfig";
import { isSessionSigningConfigured } from "@/lib/sessionCookie";
import { isSupabaseConfigured } from "@/lib/supabase/client";

/**
 * Testable operational health check handler.
 * Exposes ONLY non-secret booleans and safe mode identifiers — never API keys,
 * Redis URLs/tokens, session secrets, stack traces, or personal data.
 */
export function handleHealthGet(
  env: Record<string, string | undefined> = process.env
): NextResponse {
  const liveProviderConfigured = isLiveProviderConfigured(env);
  const quotaStatus = getQuotaStoreConfigStatus(env, {
    liveProviderActive: liveProviderConfigured,
  });
  const configReport = validateProductionConfig(env);
  const sessionSigningConfigured = isSessionSigningConfigured(env);

  // Report "degraded" when live Gemini is enabled in production without valid
  // durable quota / session-signing config, while keeping HTTP 200 so uptime
  // monitors can distinguish misconfiguration from hard process crashes.
  const isHealthy =
    env.NODE_ENV === "production" && liveProviderConfigured
      ? configReport.readyForLiveProduction
      : quotaStatus.mode !== "unconfigured";

  return NextResponse.json(
    {
      status: isHealthy ? "ok" : "degraded",
      app: BRAND_NAME,
      timestamp: new Date().toISOString(),
      supabaseConfigured: isSupabaseConfigured(),
      imageProvider: getConfiguredProviderName(env),
      liveProviderConfigured,
      quotaStoreMode: quotaStatus.mode,
      durableQuotaConfigured: quotaStatus.durableConfigured,
      sessionSigningConfigured,
      liveConfigValid: configReport.readyForLiveProduction,
    },
    {
      headers: {
        "Cache-Control": "no-store, private, max-age=0",
        Pragma: "no-cache",
      },
    }
  );
}
