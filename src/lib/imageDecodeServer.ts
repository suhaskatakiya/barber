import sharp from "sharp";
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_PIXELS,
  type AllowedImageMimeType,
  type ImageValidationFailure,
} from "@/lib/imageValidation";

const SHARP_FORMAT_TO_MIME: Record<string, AllowedImageMimeType | undefined> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export const IMAGE_DECODE_TIMEOUT_SECONDS = 5;

export type DecodedImageResult =
  | {
      ok: true;
      value: {
        mimeType: AllowedImageMimeType;
        width: number;
        height: number;
        byteLength: number;
      };
    }
  | ImageValidationFailure;

function fail(
  code: ImageValidationFailure["code"],
  message: string,
  httpStatus: 400 | 413 = 400
): ImageValidationFailure {
  return { ok: false, code, message, httpStatus };
}

/**
 * Server-only full pixel-level image decoder and verifier backed by `sharp` (libvips).
 * - Rejects header-only fakes, truncated streams, corrupt image data, and decompression bombs.
 * - Rejects animated/multi-page images and unsupported formats (SVG, GIF, BMP, HTML, TIFF, etc.).
 * - Never writes image data to disk and never returns internal decoder error details.
 */
export async function decodeAndVerifyImageBuffer(
  bytes: Buffer,
  expectedMime: AllowedImageMimeType
): Promise<DecodedImageResult> {
  if (!Buffer.isBuffer(bytes) || bytes.byteLength <= 0) {
    return fail(
      "invalid_image_type",
      "Photo appears to be empty. Please choose another image."
    );
  }

  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return fail(
      "image_too_large",
      "Photo is too large to send. Please try a smaller image (under 4 MB).",
      413
    );
  }

  try {
    const pipeline = sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_IMAGE_PIXELS,
      sequentialRead: true,
      animated: false,
      unlimited: false,
    }).timeout({ seconds: IMAGE_DECODE_TIMEOUT_SECONDS });

    const metadata = await pipeline.metadata();
    const detectedMime = metadata.format
      ? SHARP_FORMAT_TO_MIME[metadata.format.toLowerCase()]
      : undefined;

    if (!detectedMime) {
      return fail(
        "invalid_image_type",
        "Only valid JPEG, PNG, and WebP photos are supported."
      );
    }

    if (detectedMime !== expectedMime) {
      return fail(
        "invalid_image_type",
        "Image file type does not match its actual decoded format."
      );
    }

    if ((metadata.pages ?? 1) > 1) {
      return fail(
        "invalid_image_type",
        "Animated or multi-page images are not supported. Please upload a still photo."
      );
    }

    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1
    ) {
      return fail(
        "image_dimensions_exceeded",
        "Image dimensions could not be verified. Please try another photo."
      );
    }

    if (
      width > MAX_IMAGE_DIMENSION ||
      height > MAX_IMAGE_DIMENSION ||
      width * height > MAX_IMAGE_PIXELS
    ) {
      return fail(
        "image_dimensions_exceeded",
        `Photo must be at most ${MAX_IMAGE_DIMENSION}×${MAX_IMAGE_DIMENSION}px before sending.`
      );
    }

    // Force a full pixel decode to catch truncated bodies, corrupt scanlines, and forged headers.
    const { info } = await pipeline.raw().toBuffer({ resolveWithObject: true });

    const decodedFormat = SHARP_FORMAT_TO_MIME[String(info.format).toLowerCase()];
    // `info.format` for `.raw()` is "raw", so verify decoded dimensions match metadata strictly.
    if (
      (decodedFormat && decodedFormat !== expectedMime) ||
      info.width !== width ||
      info.height !== height ||
      info.width > MAX_IMAGE_DIMENSION ||
      info.height > MAX_IMAGE_DIMENSION ||
      info.width * info.height > MAX_IMAGE_PIXELS
    ) {
      return fail(
        "invalid_image_type",
        "Image data failed integrity verification. Please try another photo."
      );
    }

    return {
      ok: true,
      value: {
        mimeType: detectedMime,
        width: info.width,
        height: info.height,
        byteLength: bytes.byteLength,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message.toLowerCase() : "";
    if (message.includes("pixel limit")) {
      return fail(
        "image_dimensions_exceeded",
        `Photo exceeds the maximum allowed size (${MAX_IMAGE_DIMENSION}×${MAX_IMAGE_DIMENSION}px).`
      );
    }
    return fail(
      "invalid_image_type",
      "Photo could not be decoded safely. Please upload a valid, uncorrupted JPEG, PNG, or WebP photo."
    );
  }
}

/**
 * Verifies an upstream provider output image buffer with generous output dimension bounds
 * (supports 1K generated outputs such as 896×1152 / 1024×1024) while still preventing
 * corrupted or decompression-bomb responses.
 */
export async function decodeAndVerifyOutputImageBuffer(
  bytes: Buffer,
  expectedMime: AllowedImageMimeType,
  maxBytes: number
): Promise<boolean> {
  if (!Buffer.isBuffer(bytes) || bytes.byteLength <= 0 || bytes.byteLength > maxBytes) {
    return false;
  }

  try {
    const MAX_OUTPUT_PIXELS = 4096 * 4096;
    const pipeline = sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_OUTPUT_PIXELS,
      sequentialRead: true,
      animated: false,
      unlimited: false,
    }).timeout({ seconds: IMAGE_DECODE_TIMEOUT_SECONDS });

    const metadata = await pipeline.metadata();
    const detectedMime = metadata.format
      ? SHARP_FORMAT_TO_MIME[metadata.format.toLowerCase()]
      : undefined;
    if (!detectedMime || detectedMime !== expectedMime) {
      return false;
    }
    if ((metadata.pages ?? 1) > 1) {
      return false;
    }

    await pipeline.raw().toBuffer({ resolveWithObject: true });
    return true;
  } catch {
    return false;
  }
}
