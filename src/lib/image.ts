import type { CapturedPhoto, PhotoAngle } from "@/lib/types";

export const MAX_CLIENT_IMAGE_DIMENSION = 1024;
const TARGET_WIDTH = 600;
const TARGET_HEIGHT = 800; // 3:4 portrait framing (strictly <= MAX_CLIENT_IMAGE_DIMENSION)
const JPEG_QUALITY = 0.85;

function cropDrawImage(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number
) {
  const srcRatio = srcWidth / srcHeight;
  const dstRatio = dstWidth / dstHeight;

  let sx = 0;
  let sy = 0;
  let sw = srcWidth;
  let sh = srcHeight;

  if (srcRatio > dstRatio) {
    sw = Math.round(srcHeight * dstRatio);
    sx = Math.round((srcWidth - sw) / 2);
  } else if (srcRatio < dstRatio) {
    sh = Math.round(srcWidth / dstRatio);
    sy = Math.round((srcHeight - sh) / 2);
  }

  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dstWidth, dstHeight);
}

/**
 * Re-encodes an image blob onto a fresh canvas (3:4 crop, capped at 600x800 JPEG).
 * Drawing to canvas strips all EXIF, GPS, and camera metadata on-device.
 */
export async function processFileToMemoryPhoto(
  file: Blob,
  angle: PhotoAngle
): Promise<CapturedPhoto> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Failed to decode image."));
      element.src = objectUrl;
    });

    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;

    if (srcWidth <= 0 || srcHeight <= 0) {
      throw new Error("Image has invalid dimensions.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = TARGET_WIDTH;
    canvas.height = TARGET_HEIGHT;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas context unavailable.");
    }

    cropDrawImage(ctx, img, srcWidth, srcHeight, TARGET_WIDTH, TARGET_HEIGHT);
    const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);

    // Clear canvas buffer immediately after encoding.
    canvas.width = 0;
    canvas.height = 0;

    return {
      angle,
      dataUrl,
      width: TARGET_WIDTH,
      height: TARGET_HEIGHT,
      exifStripped: true,
      capturedAt: new Date().toISOString(),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Captures the current video frame onto a fresh canvas (3:4 crop, JPEG).
 * Produces clean in-memory image bytes without any camera metadata.
 */
export function captureVideoFrameToMemoryPhoto(
  video: HTMLVideoElement,
  angle: PhotoAngle
): CapturedPhoto {
  const srcWidth = video.videoWidth;
  const srcHeight = video.videoHeight;

  if (srcWidth <= 0 || srcHeight <= 0) {
    throw new Error("Video frame is not ready yet.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = TARGET_WIDTH;
  canvas.height = TARGET_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas context unavailable.");
  }

  cropDrawImage(ctx, video, srcWidth, srcHeight, TARGET_WIDTH, TARGET_HEIGHT);
  const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);

  canvas.width = 0;
  canvas.height = 0;

  return {
    angle,
    dataUrl,
    width: TARGET_WIDTH,
    height: TARGET_HEIGHT,
    exifStripped: true,
    capturedAt: new Date().toISOString(),
  };
}
