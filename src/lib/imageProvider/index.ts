import { mockImageProvider } from "./mock";
import type { ImageProvider } from "./types";

export type { GeneratePreviewsInput, ImageProvider } from "./types";

/**
 * Client-safe image provider accessor.
 * Live provider selection is strictly server-side via IMAGE_PROVIDER in API routes;
 * client bundles always resolve to the local mock provider.
 */
export function getImageProvider(): ImageProvider {
  return mockImageProvider;
}
