"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ConsentGate } from "@/components/ConsentGate";
import { PhotoCaptureCard } from "@/components/PhotoCaptureCard";
import { PrivacyModeNotice } from "@/components/PrivacyModeNotice";
import { CAPTURE_COPY } from "@/content/copy";
import { isRegularAllowanceExhausted } from "@/lib/previewFlow";
import { useAppStore } from "@/lib/store";

export default function CapturePage() {
  const router = useRouter();
  const { state, setPhoto, deletePhotos } = useAppStore();
  const [error, setError] = useState<string | null>(null);
  const [cameraResetToken, setCameraResetToken] = useState(0);

  const hasFront = Boolean(state.photos.front);
  const hasSide = Boolean(state.photos.side);
  const hasAnyPhoto = hasFront || hasSide;
  const readyCount = (hasFront ? 1 : 0) + (hasSide ? 1 : 0);
  const allowanceExhausted = isRegularAllowanceExhausted({
    provider: state.previewProvider,
    callsUsed: state.previewCallsUsed,
    retriesUsed: state.previewRetriesUsed,
    quotaExhausted: state.previewQuotaExhausted,
  });

  function handleContinue() {
    if (!hasFront || !hasSide) {
      setError(CAPTURE_COPY.requireBothError);
      return;
    }
    setError(null);
    router.push("/preferences");
  }

  function handleDeleteAll() {
    setCameraResetToken((prev) => prev + 1);
    deletePhotos();
    setError(null);
  }

  return (
    <ConsentGate>
      <AppShell maxWidth="wide">
        <div className="flex flex-col gap-5">
          <header className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-ink">
                {CAPTURE_COPY.heading}
              </h1>
              <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums">
                {readyCount}/2 ready
              </span>
            </div>
            <p className="text-sm leading-relaxed text-ink-muted">{CAPTURE_COPY.intro}</p>
            <PrivacyModeNotice compact />
            <p className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
              {CAPTURE_COPY.memoryNote}
            </p>
          </header>

          {state.photosDeletedNotice && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-xl border border-accent/25 bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-accent"
            >
              {CAPTURE_COPY.deletedNotice}
            </p>
          )}

          {allowanceExhausted && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-xl border border-warn-line bg-warn-soft px-3.5 py-2.5 text-xs leading-relaxed text-warn-ink"
            >
              {CAPTURE_COPY.allowanceExhaustedNotice}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <PhotoCaptureCard
              angle="front"
              title={CAPTURE_COPY.frontTitle}
              hint={CAPTURE_COPY.frontHint}
              photo={state.photos.front}
              resetToken={cameraResetToken}
              onCapture={(photo) => {
                setPhoto("front", photo);
                if (error) setError(null);
              }}
            />

            <PhotoCaptureCard
              angle="side"
              title={CAPTURE_COPY.sideTitle}
              hint={CAPTURE_COPY.sideHint}
              photo={state.photos.side}
              resetToken={cameraResetToken}
              onCapture={(photo) => {
                setPhoto("side", photo);
                if (error) setError(null);
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleDeleteAll}
            disabled={!hasAnyPhoto}
            className="min-h-[44px] w-full rounded-xl border border-danger-line bg-danger-soft px-4 text-sm font-semibold text-danger transition hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {CAPTURE_COPY.deleteButton}
          </button>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
            <button
              type="button"
              onClick={handleContinue}
              className="min-h-[48px] flex-1 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              {CAPTURE_COPY.cta}
            </button>
            <Link
              href="/start"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-line-strong bg-surface px-5 text-sm font-medium text-ink transition hover:bg-paper"
            >
              {CAPTURE_COPY.back}
            </Link>
          </div>
        </div>
      </AppShell>
    </ConsentGate>
  );
}
