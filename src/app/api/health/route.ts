import type { NextResponse } from "next/server";
import { handleHealthGet } from "@/lib/healthHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(): NextResponse {
  return handleHealthGet();
}
