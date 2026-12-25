import type { NextResponse } from "next/server";
import { handleSessionGet } from "@/lib/sessionHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  return handleSessionGet(request);
}
