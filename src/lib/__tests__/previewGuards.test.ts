import { afterEach, describe, expect, it, vi } from "vitest";
import { buildBeardEditPrompt } from "@/content/previewPrompts";
import { DEFAULT_PREFERENCES } from "@/lib/brief";
import {
  logProviderCall,
  MAX_IMAGE_BYTES,
  PreviewGuardStore,
  validatePreviewRequest,
} from "@/lib/previewGuards";

import { makeJpegBuffer, makePngBuffer } from "@/lib/__tests__/imageFixtures";

const VALID_JPEG_DATA_URL = `data:image/jpeg;base64,${makeJpegBuffer(600, 800).toString("base64")}`;
const OVERSIZED_DIM_PNG_DATA_URL = `data:image/png;base64,${makePngBuffer(1200, 800).toString("base64")}`;

function buildValidPayload(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: "sess_test_123",
    consent: {
      isAdult18Plus: true,
      briefOnlyConsent: true,
    },
    optionVariant: "primary",
    isRetry: false,
    frontPhoto: {
      dataUrl: VALID_JPEG_DATA_URL,
      width: 600,
      height: 800,
    },
    preferences: { ...DEFAULT_PREFERENCES },
    ...overrides,
  };
}

describe("preview request validation", () => {
  it("accepts a valid request payload even when client omits dimensions", () => {
    const result = validatePreviewRequest(
      buildValidPayload({
        frontPhoto: { dataUrl: VALID_JPEG_DATA_URL },
      })
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.frontImage.mimeType).toBe("image/jpeg");
      expect(result.value.width).toBe(600);
      expect(result.value.height).toBe(800);
      expect(result.value.optionVariant).toBe("primary");
    }
  });

  it("rejects missing 18+ or brief-only consent", () => {
    const noAge = validatePreviewRequest(
      buildValidPayload({
        consent: { isAdult18Plus: false, briefOnlyConsent: true },
      })
    );
    expect(noAge.ok).toBe(false);
    if (!noAge.ok) {
      expect(noAge.error.code).toBe("consent_required");
      expect(noAge.error.httpStatus).toBe(403);
    }

    const noConsent = validatePreviewRequest(
      buildValidPayload({
        consent: { isAdult18Plus: true, briefOnlyConsent: false },
      })
    );
    expect(noConsent.ok).toBe(false);
    if (!noConsent.ok) {
      expect(noConsent.error.code).toBe("consent_required");
      expect(noConsent.error.httpStatus).toBe(403);
    }
  });

  it("rejects unsupported image MIME types", () => {
    const svg = `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`;
    const result = validatePreviewRequest(
      buildValidPayload({ frontPhoto: { dataUrl: svg, width: 600, height: 800 } })
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("invalid_image_type");
      expect(result.error.httpStatus).toBe(400);
    }
  });

  it("rejects images larger than 4 MB", () => {
    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 16, 1).toString("base64");
    const result = validatePreviewRequest(
      buildValidPayload({
        frontPhoto: {
          dataUrl: `data:image/jpeg;base64,${oversized}`,
          width: 600,
          height: 800,
        },
      })
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("image_too_large");
      expect(result.error.httpStatus).toBe(413);
    }
  });

  it("rejects images whose real dimensions exceed 1024px even if client spoofs smaller values", () => {
    const result = validatePreviewRequest(
      buildValidPayload({
        frontPhoto: {
          dataUrl: OVERSIZED_DIM_PNG_DATA_URL,
          // Client lies about dimensions — server must parse actual PNG header.
          width: 600,
          height: 800,
        },
      })
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("image_dimensions_exceeded");
      expect(result.error.httpStatus).toBe(400);
    }
  });

  it("rejects invalid preference enum values", () => {
    const result = validatePreviewRequest(
      buildValidPayload({
        preferences: { ...DEFAULT_PREFERENCES, length: "extremely-huge" },
      })
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("invalid_request");
    }
  });
});

describe("preview session and daily caps", () => {
  it("allows 2 regular calls plus 1 retry (hard max 3 per session)", () => {
    const store = new PreviewGuardStore();
    const now = new Date("2026-12-22T12:00:00Z");

    expect(
      store.checkAndReserve({ sessionId: "s1", isRetry: false, dailyCap: 10, now }).ok
    ).toBe(true);
    expect(
      store.checkAndReserve({ sessionId: "s1", isRetry: false, dailyCap: 10, now }).ok
    ).toBe(true);

    // 3rd non-retry call blocked
    const thirdRegular = store.checkAndReserve({
      sessionId: "s1",
      isRetry: false,
      dailyCap: 10,
      now,
    });
    expect(thirdRegular.ok).toBe(false);
    if (!thirdRegular.ok) {
      expect(thirdRegular.error.code).toBe("session_cap_exceeded");
      expect(thirdRegular.error.message.toLowerCase()).toContain("try again later");
    }

    // 1 retry allowed (total = 3 hard max)
    const retry = store.checkAndReserve({
      sessionId: "s1",
      isRetry: true,
      dailyCap: 10,
      now,
    });
    expect(retry.ok).toBe(true);
    if (retry.ok) {
      expect(retry.usage.sessionCallsUsed).toBe(3);
      expect(retry.usage.retriesRemaining).toBe(0);
    }

    // 4th call blocked even if marked as retry
    const fourth = store.checkAndReserve({
      sessionId: "s1",
      isRetry: true,
      dailyCap: 10,
      now,
    });
    expect(fourth.ok).toBe(false);
    if (!fourth.ok) {
      expect(fourth.error.httpStatus).toBe(429);
    }
  });

  it("blocks a second retry in the same session", () => {
    const store = new PreviewGuardStore();
    const now = new Date("2026-12-22T12:00:00Z");

    expect(
      store.checkAndReserve({ sessionId: "s2", isRetry: false, dailyCap: 10, now }).ok
    ).toBe(true);
    expect(
      store.checkAndReserve({ sessionId: "s2", isRetry: true, dailyCap: 10, now }).ok
    ).toBe(true);

    const secondRetry = store.checkAndReserve({
      sessionId: "s2",
      isRetry: true,
      dailyCap: 10,
      now,
    });
    expect(secondRetry.ok).toBe(false);
    if (!secondRetry.ok) {
      expect(secondRetry.error.code).toBe("retry_cap_exceeded");
      expect(secondRetry.error.message.toLowerCase()).toContain("try again later");
    }
  });

  it("enforces daily cap from env and resets the next UTC day", () => {
    const store = new PreviewGuardStore();
    const day1 = new Date("2026-12-22T23:55:00Z");
    const day2 = new Date("2026-12-23T00:05:00Z");

    expect(
      store.checkAndReserve({ sessionId: "a", isRetry: false, dailyCap: 2, now: day1 }).ok
    ).toBe(true);
    expect(
      store.checkAndReserve({ sessionId: "b", isRetry: false, dailyCap: 2, now: day1 }).ok
    ).toBe(true);

    const overCap = store.checkAndReserve({
      sessionId: "c",
      isRetry: false,
      dailyCap: 2,
      now: day1,
    });
    expect(overCap.ok).toBe(false);
    if (!overCap.ok) {
      expect(overCap.error.code).toBe("daily_cap_exceeded");
      expect(overCap.error.message.toLowerCase()).toContain("try again later");
    }

    // Next UTC day resets cleanly
    expect(
      store.checkAndReserve({ sessionId: "c", isRetry: false, dailyCap: 2, now: day2 }).ok
    ).toBe(true);
  });
});

describe("prompt template and minimal logging", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("builds a beard-only prompt preserving face, skin tone, hair, lighting, and pose", () => {
    const prompt = buildBeardEditPrompt(
      { ...DEFAULT_PREFERENCES, length: "medium", shape: "boxed", notes: "Keep neat." },
      "primary"
    );

    expect(prompt).toContain("Edit ONLY the facial hair");
    expect(prompt).toContain("face shape");
    expect(prompt).toContain("skin tone");
    expect(prompt).toContain("hair");
    expect(prompt).toContain("lighting");
    expect(prompt).toContain("background");
    expect(prompt).toContain("pose");
    expect(prompt).toContain("medium beard");
    expect(prompt).toContain("boxed silhouette");
    expect(prompt).toContain("Keep neat.");
  });

  it("logs only status, duration, and provider metadata (no image or prompt)", () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    logProviderCall({
      provider: "gemini",
      status: "ok",
      durationMs: 1423.6,
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(String(spy.mock.calls[0][0]));
    expect(logged.provider).toBe("gemini");
    expect(logged.status).toBe("ok");
    expect(logged.durationMs).toBe(1424);
    expect(Object.keys(logged)).not.toContain("prompt");
    expect(Object.keys(logged)).not.toContain("image");
    expect(Object.keys(logged)).not.toContain("dataUrl");
    expect(Object.keys(logged)).not.toContain("sessionId");
  });
});
