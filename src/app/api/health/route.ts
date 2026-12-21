import { NextResponse } from "next/server";
import { BRAND_NAME } from "@/config/brand";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    status: "ok",
    app: BRAND_NAME,
    timestamp: new Date().toISOString(),
    supabaseConfigured: isSupabaseConfigured(),
    imageProvider: process.env.NEXT_PUBLIC_IMAGE_PROVIDER || "mock",
  });
}

