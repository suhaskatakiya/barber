import { mockImageProvider } from "./mock";
import type { ImageProvider } from "./types";

export type { GeneratePreviewsInput, ImageProvider } from "./types";

/**
 * Env-selected image provider factory.
 * Defaults safely to `mockImageProvider` when no remote provider is configured.
 */
export function getImageProvider(): ImageProvider {
  const configured = (process.env.NEXT_PUBLIC_IMAGE_PROVIDER || "mock").toLowerCase();

  switch (configured) {
    case "mock":
    default:
      return mockImageProvider;
  }
}

