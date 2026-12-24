import { describe, expect, it } from "vitest";
import {
  makeJpegBuffer,
  makePngBuffer,
  makeWebpVp8lBuffer,
  makeWebpVp8LossyBuffer,
  makeWebpVp8xBuffer,
} from "@/lib/__tests__/imageFixtures";
import {
  detectImageFormat,
  extractImageDimensions,
  inspectImageDataUrl,
  MAX_IMAGE_BYTES,
} from "@/lib/imageValidation";

function toDataUrl(mime: string, buf: Buffer): string {
  return `data:${mime};base64,${buf.toString("base64")}`;
}

describe("binary image validation", () => {
  it("accepts valid PNG, JPEG (baseline & progressive), and WebP (VP8X/VP8/VP8L)", () => {
    const cases = [
      { mime: "image/png", buf: makePngBuffer(600, 800), w: 600, h: 800 },
      { mime: "image/jpeg", buf: makeJpegBuffer(640, 480, 0xc0), w: 640, h: 480 },
      { mime: "image/jpeg", buf: makeJpegBuffer(1024, 1024, 0xc2), w: 1024, h: 1024 },
      { mime: "image/webp", buf: makeWebpVp8xBuffer(512, 768), w: 512, h: 768 },
      { mime: "image/webp", buf: makeWebpVp8LossyBuffer(600, 800), w: 600, h: 800 },
      { mime: "image/webp", buf: makeWebpVp8lBuffer(320, 240), w: 320, h: 240 },
    ];

    for (const c of cases) {
      const result = inspectImageDataUrl(toDataUrl(c.mime, c.buf));
      expect(result.ok, `${c.mime} ${c.w}x${c.h}`).toBe(true);
      if (result.ok) {
        expect(result.value.mimeType).toBe(c.mime);
        expect(result.value.width).toBe(c.w);
        expect(result.value.height).toBe(c.h);
      }
    }
  });

  it("rejects mismatched declared MIME type vs real image bytes", () => {
    const pngAsJpeg = inspectImageDataUrl(
      toDataUrl("image/jpeg", makePngBuffer(600, 800))
    );
    expect(pngAsJpeg.ok).toBe(false);
    if (!pngAsJpeg.ok) {
      expect(pngAsJpeg.code).toBe("invalid_image_type");
      expect(pngAsJpeg.httpStatus).toBe(400);
    }

    const jpegAsPng = inspectImageDataUrl(
      toDataUrl("image/png", makeJpegBuffer(600, 800))
    );
    expect(jpegAsPng.ok).toBe(false);
    if (!jpegAsPng.ok) {
      expect(jpegAsPng.code).toBe("invalid_image_type");
    }
  });

  it("rejects fake or unsupported image bytes (SVG, GIF, plain text)", () => {
    expect(detectImageFormat(Buffer.from("<svg></svg>"))).toBeNull();
    expect(detectImageFormat(Buffer.from("GIF89a\x01\x00\x01\x00"))).toBeNull();

    const fakeJpeg = inspectImageDataUrl(
      toDataUrl("image/jpeg", Buffer.from("not actually a jpeg"))
    );
    expect(fakeJpeg.ok).toBe(false);
    if (!fakeJpeg.ok) {
      expect(fakeJpeg.code).toBe("invalid_image_type");
    }
  });

  it("rejects truncated and malformed headers safely", () => {
    // Truncated PNG
    const shortPng = makePngBuffer(600, 800).subarray(0, 20);
    expect(extractImageDimensions(shortPng, "image/png")).toBeNull();
    expect(inspectImageDataUrl(toDataUrl("image/png", shortPng)).ok).toBe(false);

    // JPEG missing SOF marker before EOI
    const jpegNoSof = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x02, 0xff, 0xd9]);
    expect(extractImageDimensions(jpegNoSof, "image/jpeg")).toBeNull();
    expect(inspectImageDataUrl(toDataUrl("image/jpeg", jpegNoSof)).ok).toBe(false);

    // JPEG with out-of-bounds segment length
    const badLenJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff, 0x00]);
    expect(extractImageDimensions(badLenJpeg, "image/jpeg")).toBeNull();

    // WebP with corrupted VP8L signature byte
    const badVp8l = makeWebpVp8lBuffer(300, 300);
    badVp8l[20] = 0x00;
    expect(extractImageDimensions(badVp8l, "image/webp")).toBeNull();

    // WebP with corrupted VP8 keyframe start code
    const badVp8 = makeWebpVp8LossyBuffer(300, 300);
    badVp8[23] = 0x00;
    expect(extractImageDimensions(badVp8, "image/webp")).toBeNull();

    // WebP with truncated RIFF size
    const truncatedWebp = makeWebpVp8xBuffer(300, 300);
    truncatedWebp.writeUInt32LE(500, 4);
    expect(extractImageDimensions(truncatedWebp, "image/webp")).toBeNull();
  });

  it("rejects oversized images (> 4 MB) before full decode with 413", () => {
    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 16, 0x41);
    const result = inspectImageDataUrl(toDataUrl("image/jpeg", oversized));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("image_too_large");
      expect(result.httpStatus).toBe(413);
    }
  });

  it("rejects images with invalid or >1024px real dimensions", () => {
    const tooWide = inspectImageDataUrl(toDataUrl("image/png", makePngBuffer(1025, 500)));
    expect(tooWide.ok).toBe(false);
    if (!tooWide.ok) {
      expect(tooWide.code).toBe("image_dimensions_exceeded");
      expect(tooWide.httpStatus).toBe(400);
    }

    const bomb = inspectImageDataUrl(toDataUrl("image/jpeg", makeJpegBuffer(8000, 8000)));
    expect(bomb.ok).toBe(false);
    if (!bomb.ok) {
      expect(bomb.code).toBe("image_dimensions_exceeded");
    }

    const zeroDim = inspectImageDataUrl(toDataUrl("image/png", makePngBuffer(0, 400)));
    expect(zeroDim.ok).toBe(false);
    if (!zeroDim.ok) {
      expect(zeroDim.code).toBe("image_dimensions_exceeded");
    }
  });

  it("rejects non-canonical or corrupted base64 strings", () => {
    const badB64 = inspectImageDataUrl("data:image/png;base64,!!!not-base64!!!");
    expect(badB64.ok).toBe(false);
    if (!badB64.ok) {
      expect(badB64.code).toBe("invalid_image_type");
    }
  });
});
