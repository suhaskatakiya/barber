export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB decoded binary cap
export const MAX_IMAGE_DIMENSION = 1024; // Max width or height (px) for uploaded photos
export const MAX_IMAGE_PIXELS = MAX_IMAGE_DIMENSION * MAX_IMAGE_DIMENSION; // 1,048,576 px
export const MAX_DATA_URL_LENGTH = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 256;
export const MAX_JSON_BODY_BYTES = 6 * 1024 * 1024; // Raw JSON request cap (6 MB)

const MAX_JPEG_SEGMENTS = 1024;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export type ImageValidationErrorCode =
  "invalid_image_type" | "image_too_large" | "image_dimensions_exceeded";

export interface ImageValidationFailure {
  ok: false;
  code: ImageValidationErrorCode;
  message: string;
  httpStatus: 400 | 413;
}

export interface ImageValidationSuccess {
  ok: true;
  value: {
    mimeType: AllowedImageMimeType;
    base64: string;
    byteLength: number;
    width: number;
    height: number;
  };
}

export type ImageValidationResult = ImageValidationSuccess | ImageValidationFailure;

function fail(
  code: ImageValidationErrorCode,
  message: string,
  httpStatus: 400 | 413 = 400
): ImageValidationFailure {
  return { ok: false, code, message, httpStatus };
}

function hasPrefix(bytes: Uint8Array, prefix: readonly number[]): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (start < 0 || start + length > bytes.length) return "";
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function readUInt16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUInt32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readUInt24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function readUInt32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

export function detectImageFormat(bytes: Uint8Array): AllowedImageMimeType | null {
  if (hasPrefix(bytes, PNG_SIGNATURE)) {
    return "image/png";
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  // 8-byte signature + 4-byte length + 4-byte "IHDR" + 13-byte IHDR data + 4-byte CRC = 33 bytes
  if (bytes.length < 33) return null;
  if (!hasPrefix(bytes, PNG_SIGNATURE)) return null;

  const ihdrLength = readUInt32BE(bytes, 8);
  const ihdrType = readAscii(bytes, 12, 4);
  if (ihdrLength !== 13 || ihdrType !== "IHDR") return null;

  const width = readUInt32BE(bytes, 16);
  const height = readUInt32BE(bytes, 20);
  const bitDepth = bytes[24];
  const colorType = bytes[25];

  const validBitDepths = new Set([1, 2, 4, 8, 16]);
  const validColorTypes = new Set([0, 2, 3, 4, 6]);
  if (!validBitDepths.has(bitDepth) || !validColorTypes.has(colorType)) {
    return null;
  }

  return { width, height };
}

function parseJpegDimensions(
  bytes: Uint8Array
): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }

  let offset = 2;
  let segments = 0;

  while (offset < bytes.length && segments < MAX_JPEG_SEGMENTS) {
    segments += 1;

    // Require 0xFF marker prefix.
    if (bytes[offset] !== 0xff) {
      return null;
    }

    // Skip optional fill 0xFF bytes.
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }

    if (offset >= bytes.length) {
      return null;
    }

    const marker = bytes[offset];
    offset += 1;

    // Standalone markers with no length field (RST0-RST7, TEM, SOI).
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xd8) {
      continue;
    }

    // End of image or start of scan before any SOF marker means invalid/missing header.
    if (marker === 0xd9 || marker === 0xda) {
      return null;
    }

    if (offset + 2 > bytes.length) {
      return null;
    }

    const segmentLength = readUInt16BE(bytes, offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      return null;
    }

    // Start Of Frame markers (baseline, extended sequential, progressive, etc., excluding DHT/DAC/JPG).
    const isSofMarker =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSofMarker) {
      // SOF segment layout: [len(2), precision(1), height(2), width(2), components(1), ...]
      if (segmentLength < 8) return null;
      const height = readUInt16BE(bytes, offset + 3);
      const width = readUInt16BE(bytes, offset + 5);
      const components = bytes[offset + 7];
      if (components < 1 || components > 4) return null;
      return { width, height };
    }

    offset += segmentLength;
  }

  return null;
}

function parseWebpDimensions(
  bytes: Uint8Array
): { width: number; height: number } | null {
  if (bytes.length < 30) return null;
  if (readAscii(bytes, 0, 4) !== "RIFF" || readAscii(bytes, 8, 4) !== "WEBP") {
    return null;
  }

  const riffSize = readUInt32LE(bytes, 4);
  if (riffSize < 12 || riffSize + 8 > bytes.length) {
    return null;
  }

  const chunkType = readAscii(bytes, 12, 4);
  const chunkSize = readUInt32LE(bytes, 16);
  if (20 + chunkSize > bytes.length) {
    return null;
  }

  // Extended WebP (VP8X)
  if (chunkType === "VP8X") {
    if (chunkSize < 10) return null;
    const width = readUInt24LE(bytes, 24) + 1;
    const height = readUInt24LE(bytes, 27) + 1;
    return { width, height };
  }

  // Lossy WebP (VP8 )
  if (chunkType === "VP8 ") {
    if (chunkSize < 10) return null;
    // Keyframe start code at bytes 23..25: 0x9D 0x01 0x2A
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) {
      return null;
    }
    const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
    const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
    return { width, height };
  }

  // Lossless WebP (VP8L)
  if (chunkType === "VP8L") {
    if (chunkSize < 5 || bytes[20] !== 0x2f) return null;
    const b0 = bytes[21];
    const b1 = bytes[22];
    const b2 = bytes[23];
    const b3 = bytes[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { width, height };
  }

  return null;
}

export function extractImageDimensions(
  bytes: Uint8Array,
  format: AllowedImageMimeType
): { width: number; height: number } | null {
  switch (format) {
    case "image/png":
      return parsePngDimensions(bytes);
    case "image/jpeg":
      return parseJpegDimensions(bytes);
    case "image/webp":
      return parseWebpDimensions(bytes);
    default:
      return null;
  }
}

/**
 * Strictly validates a base64 image data URL on the server:
 * 1. Guards string & estimated decoded size BEFORE allocating a Buffer.
 * 2. Validates declared MIME type and base64 syntax.
 * 3. Verifies actual binary magic bytes match the declared MIME type.
 * 4. Parses real width and height from image headers (never trusts client values).
 * 5. Enforces max dimensions (1024x1024) and total pixel cap.
 */
export function inspectImageDataUrl(dataUrl: string): ImageValidationResult {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
    return fail("invalid_image_type", "Please upload a JPEG, PNG, or WebP photo.");
  }

  // Check raw length BEFORE slicing or decoding to avoid memory-exhaustion attacks.
  if (dataUrl.length > MAX_DATA_URL_LENGTH) {
    return fail(
      "image_too_large",
      "Photo is too large to send. Please try a smaller image (under 4 MB).",
      413
    );
  }

  const commaIndex = dataUrl.indexOf(",");
  if (commaIndex === -1 || commaIndex > 64) {
    return fail(
      "invalid_image_type",
      "Photo data could not be read. Please choose another image."
    );
  }

  const header = dataUrl.slice(5, commaIndex).toLowerCase();
  const rawBase64 = dataUrl.slice(commaIndex + 1);
  const match = header.match(/^([a-z0-9/+.-]+);base64$/);
  const declaredMime = match?.[1] as AllowedImageMimeType | undefined;

  if (!declaredMime || !ALLOWED_IMAGE_MIME_TYPES.includes(declaredMime)) {
    return fail("invalid_image_type", "Only JPEG, PNG, and WebP photos are supported.");
  }

  // Strip optional ASCII whitespace before validating canonical base64.
  const base64 = rawBase64.replace(/\s+/g, "");
  if (!base64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    return fail(
      "invalid_image_type",
      "Photo encoding is invalid. Please re-select your photo."
    );
  }

  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const estimatedBytes = Math.floor((base64.length * 3) / 4) - padding;

  if (estimatedBytes <= 0) {
    return fail(
      "invalid_image_type",
      "Photo appears to be empty. Please choose another image."
    );
  }

  if (estimatedBytes > MAX_IMAGE_BYTES) {
    return fail(
      "image_too_large",
      "Photo is too large to send. Please try a smaller image (under 4 MB).",
      413
    );
  }

  const buffer = Buffer.from(base64, "base64");
  if (buffer.byteLength <= 0) {
    return fail(
      "invalid_image_type",
      "Photo appears to be empty. Please choose another image."
    );
  }

  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    return fail(
      "image_too_large",
      "Photo is too large to send. Please try a smaller image (under 4 MB).",
      413
    );
  }

  const detectedMime = detectImageFormat(buffer);
  if (!detectedMime) {
    return fail(
      "invalid_image_type",
      "Uploaded file is not a valid JPEG, PNG, or WebP image."
    );
  }

  if (detectedMime !== declaredMime) {
    return fail(
      "invalid_image_type",
      "Image file type does not match its actual contents. Please re-select a valid photo."
    );
  }

  const dimensions = extractImageDimensions(buffer, detectedMime);
  if (!dimensions) {
    return fail(
      "invalid_image_type",
      "Image header appears corrupted or incomplete. Please try another photo."
    );
  }

  const { width, height } = dimensions;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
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

  return {
    ok: true,
    value: {
      mimeType: detectedMime,
      base64,
      byteLength: buffer.byteLength,
      width,
      height,
    },
  };
}
