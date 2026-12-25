import type { NextResponse } from "next/server";
import { handlePreviewPost } from "@/lib/previewHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

export async function POST(request: Request): Promise<NextResponse> {
  return handlePreviewPost(request);
}
