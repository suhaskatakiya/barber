import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  decodeAndVerifyImageBuffer,
  decodeAndVerifyOutputImageBuffer,
} from "@/lib/imageDecodeServer";
import {
  makeJpegBuffer,
  makePngBuffer,
  makeWebpVp8xBuffer,
} from "@/lib/__tests__/imageFixtures";
import { MAX_IMAGE_BYTES } from "@/lib/imageValidation";

async function makeRealImage(
  format: "jpeg" | "png" | "webp",
  width = 300,
  height = 400
): Promise<Buffer> {
  const base = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 80, g: 110, b: 90 },
    },
  });
  if (format === "png") return base.png().toBuffer();
  if (format === "webp") return base.webp().toBuffer();
  return base.jpeg({ quality: 80 }).toBuffer();
}

describe("decodeAndVerifyImageBuffer (server-side full decode)", () => {
  it("accepts real decoded JPEG, PNG, and WebP buffers within limits", async () => {
    const png = await makeRealImage("png", 600, 800);
    const jpeg = await makeRealImage("jpeg", 600, 800);
    const webp = await makeRealImage("webp", 512, 512);

    const pngRes = await decodeAndVerifyImageBuffer(png, "image/png");
    expect(pngRes.ok).toBe(true);
    if (pngRes.ok) {
      expect(pngRes.value.mimeType).toBe("image/png");
      expect(pngRes.value.width).toBe(600);
      expect(pngRes.value.height).toBe(800);
    }

    const jpegRes = await decodeAndVerifyImageBuffer(jpeg, "image/jpeg");
    expect(jpegRes.ok).toBe(true);
    if (jpegRes.ok) {
      expect(jpegRes.value.mimeType).toBe("image/jpeg");
      expect(jpegRes.value.width).toBe(600);
      expect(jpegRes.value.height).toBe(800);
    }

    const webpRes = await decodeAndVerifyImageBuffer(webp, "image/webp");
    expect(webpRes.ok).toBe(true);
    if (webpRes.ok) {
      expect(webpRes.value.mimeType).toBe("image/webp");
      expect(webpRes.value.width).toBe(512);
      expect(webpRes.value.height).toBe(512);
    }
  });

  it("rejects header-only fake PNG, JPEG, and WebP buffers that lack valid pixel data", async () => {
    expect(
      (await decodeAndVerifyImageBuffer(makePngBuffer(600, 800), "image/png")).ok
    ).toBe(false);
    expect(
      (await decodeAndVerifyImageBuffer(makeJpegBuffer(600, 800), "image/jpeg")).ok
    ).toBe(false);
    expect(
      (await decodeAndVerifyImageBuffer(makeWebpVp8xBuffer(600, 800), "image/webp")).ok
    ).toBe(false);
  });

  it("rejects truncated and corrupted real images", async () => {
    const realPng = await makeRealImage("png", 200, 200);
    const truncatedPng = realPng.subarray(0, Math.floor(realPng.byteLength * 0.55));
    expect((await decodeAndVerifyImageBuffer(truncatedPng, "image/png")).ok).toBe(false);

    const realJpeg = await makeRealImage("jpeg", 200, 200);
    const truncatedJpeg = realJpeg.subarray(0, Math.floor(realJpeg.byteLength * 0.6));
    expect((await decodeAndVerifyImageBuffer(truncatedJpeg, "image/jpeg")).ok).toBe(
      false
    );

    const corruptedPng = Buffer.from(realPng);
    corruptedPng[Math.floor(corruptedPng.byteLength * 0.7)] ^= 0xff;
    corruptedPng[Math.floor(corruptedPng.byteLength * 0.7) + 1] ^= 0xff;
    expect((await decodeAndVerifyImageBuffer(corruptedPng, "image/png")).ok).toBe(false);
  });

  it("rejects unsupported formats (SVG, GIF, BMP, HTML) and mismatched MIME types", async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'
    );
    const html = Buffer.from("<html><body>hello</body></html>");
    const gif = await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .gif()
      .toBuffer();
    const bmpHeader = Buffer.from([0x42, 0x4d, 0x36, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const realPng = await makeRealImage("png", 64, 64);

    for (const buf of [svg, html, gif, bmpHeader]) {
      const res = await decodeAndVerifyImageBuffer(buf, "image/png");
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.code).toBe("invalid_image_type");
    }

    // Mismatched MIME (valid PNG claimed as JPEG)
    const mismatch = await decodeAndVerifyImageBuffer(realPng, "image/jpeg");
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.code).toBe("invalid_image_type");
  });

  it("rejects oversized files (> 4 MB), excessive dimensions (> 1024px), and pixel-count bombs", async () => {
    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 16, 0x00);
    const tooLarge = await decodeAndVerifyImageBuffer(oversized, "image/png");
    expect(tooLarge.ok).toBe(false);
    if (!tooLarge.ok) {
      expect(tooLarge.code).toBe("image_too_large");
      expect(tooLarge.httpStatus).toBe(413);
    }

    const tooWide = await makeRealImage("png", 1025, 200);
    const wideRes = await decodeAndVerifyImageBuffer(tooWide, "image/png");
    expect(wideRes.ok).toBe(false);
    if (!wideRes.ok) {
      expect(wideRes.code).toBe("image_dimensions_exceeded");
    }

    const bombPng = await makeRealImage("png", 1500, 1500);
    const bombRes = await decodeAndVerifyImageBuffer(bombPng, "image/png");
    expect(bombRes.ok).toBe(false);
    if (!bombRes.ok) {
      expect(bombRes.code).toBe("image_dimensions_exceeded");
    }
  });

  it("verifies valid provider output images including 1K portrait outputs", async () => {
    const valid1k = await makeRealImage("png", 896, 1152);
    expect(
      await decodeAndVerifyOutputImageBuffer(valid1k, "image/png", 10 * 1024 * 1024)
    ).toBe(true);
    expect(
      await decodeAndVerifyOutputImageBuffer(
        makePngBuffer(896, 1152),
        "image/png",
        10 * 1024 * 1024
      )
    ).toBe(false);
  });
});
