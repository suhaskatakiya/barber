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

export const dynamic = "force-dynamic";

export function GET() {
  const liveProviderConfigured = isLiveProviderConfigured();
  const quotaStatus = getQuotaStoreConfigStatus(process.env, {
    liveProviderActive: liveProviderConfigured,
  });
  const configReport = validateProductionConfig(process.env);

  return NextResponse.json(
    {
      status: "ok",
      app: BRAND_NAME,
      timestamp: new Date().toISOString(),
      supabaseConfigured: isSupabaseConfigured(),
      imageProvider: getConfiguredProviderName(),
      liveProviderConfigured,
      quotaStoreMode: quotaStatus.mode,
      durableQuotaConfigured: quotaStatus.durableConfigured,
      sessionSigningConfigured: isSessionSigningConfigured(),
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
