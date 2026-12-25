import { getTimeoutFromEnv } from "@/lib/previewGuards";
import { createGeminiImageProvider, getGeminiModelFromEnv } from "./gemini";
import { mockImageProvider } from "./mock";
import type { ImageProvider } from "./types";

/**
 * Server-only provider selection.
 * Controlled exclusively by server-side IMAGE_PROVIDER and GEMINI_API_KEY.
 * Keeps mock as the safe default whenever no provider key is set so the app never breaks.
 */
export function getConfiguredProviderName(
  env: Record<string, string | undefined> = process.env
): "mock" | "gemini" {
  const configured = (env.IMAGE_PROVIDER || "mock").trim().toLowerCase();

  if (configured === "gemini" && Boolean(env.GEMINI_API_KEY?.trim())) {
    return "gemini";
  }

  return "mock";
}

export function isLiveProviderConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return getConfiguredProviderName(env) !== "mock";
}

export function getServerImageProvider(
  env: Record<string, string | undefined> = process.env
): ImageProvider {
  const providerName = getConfiguredProviderName(env);

  if (providerName === "gemini") {
    const apiKey = env.GEMINI_API_KEY!.trim();
    return createGeminiImageProvider({
      apiKey,
      model: getGeminiModelFromEnv(env),
      timeoutMs: getTimeoutFromEnv(env),
    });
  }

  return mockImageProvider;
}
