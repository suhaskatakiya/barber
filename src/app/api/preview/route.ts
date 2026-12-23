import type { NextResponse } from "next/server";
import { handlePreviewPost } from "@/lib/previewHandler";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  return handlePreviewPost(request);
}
