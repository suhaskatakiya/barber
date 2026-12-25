import type { NextResponse } from "next/server";
import {
  handleConsentDelete,
  handleConsentGet,
  handleConsentPost,
} from "@/lib/consentHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  return handleConsentGet(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handleConsentPost(request);
}

export async function DELETE(request: Request): Promise<NextResponse> {
  return handleConsentDelete(request);
}
