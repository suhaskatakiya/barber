import { NextResponse } from "next/server";
import { BRAND_NAME } from "@/config/brand";
import {
  getConfiguredProviderName,
  isLiveProviderConfigured,
} from "@/lib/imageProvider/server";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    status: "ok",
    app: BRAND_NAME,
    timestamp: new Date().toISOString(),
    supabaseConfigured: isSupabaseConfigured(),
    imageProvider: getConfiguredProviderName(),
    liveProviderConfigured: isLiveProviderConfigured(),
  });
}
