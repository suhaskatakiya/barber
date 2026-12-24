"use client";

import { useEffect, useState } from "react";
import { PRIVACY_DISCLOSURE_COPY } from "@/content/copy";

export type RuntimePreviewMode = "unknown" | "mock" | "gemini";

interface HealthPayload {
  imageProvider?: string;
  liveProviderConfigured?: boolean;
}

/**
 * Fetches non-secret mode info from GET /api/health so disclosures accurately
 * distinguish mock mode from live Google Gemini transmission before consent.
 */
export function PrivacyModeNotice({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<RuntimePreviewMode>("unknown");

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<HealthPayload>) : null))
      .then((payload) => {
        if (!active || !payload) return;
        if (
          payload.liveProviderConfigured === true &&
          payload.imageProvider === "gemini"
        ) {
          setMode("gemini");
        } else if (payload.liveProviderConfigured === false) {
          setMode("mock");
        }
      })
      .catch(() => {
        // Stay on conservative "unknown" disclosure that covers both modes honestly.
      });

    return () => {
      active = false;
    };
  }, []);

  const badge =
    mode === "gemini"
      ? PRIVACY_DISCLOSURE_COPY.liveBadge
      : mode === "mock"
        ? PRIVACY_DISCLOSURE_COPY.mockBadge
        : PRIVACY_DISCLOSURE_COPY.unknownBadge;

  const body =
    mode === "gemini"
      ? PRIVACY_DISCLOSURE_COPY.liveBody
      : mode === "mock"
        ? PRIVACY_DISCLOSURE_COPY.mockBody
        : PRIVACY_DISCLOSURE_COPY.unknownBody;

  const toneClass =
    mode === "gemini"
      ? "border-warn-line bg-warn-soft text-warn-ink"
      : "border-accent/25 bg-accent-soft text-accent";

  return (
    <section
      aria-label={badge}
      className={`rounded-2xl border ${toneClass} ${compact ? "p-3" : "p-4"}`}
    >
      <p className="text-[11px] font-semibold tracking-wide uppercase">{badge}</p>
      <p className="mt-1.5 text-xs leading-relaxed text-ink">{body}</p>
    </section>
  );
}
