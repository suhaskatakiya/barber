"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { AppShell } from "@/components/AppShell";
import { CheckInPersonList } from "@/components/CheckInPersonList";
import { PreviewCard } from "@/components/PreviewCard";
import { PREVIEWS_COPY } from "@/content/copy";
import { getImageProvider } from "@/lib/imageProvider";
import { useAppStore } from "@/lib/store";

export default function PreviewsPage() {
  const router = useRouter();
  const {
    state,
    setPreviewsLoading,
    setPreviewsSuccess,
    setPreviewsError,
    selectPreview,
  } = useAppStore();

  const requestCounterRef = useRef(0);
  const { front, side } = state.photos;
  const provider = getImageProvider();

  const generate = useCallback(
    async (simulateError = false) => {
      if (!front || !side) return;
      const requestId = ++requestCounterRef.current;
      setPreviewsLoading();

      try {
        const options = await provider.generatePreviews({
          frontPhoto: front,
          sidePhoto: side,
          preferences: state.preferences,
          simulateError,
        });
        if (requestId === requestCounterRef.current) {
          setPreviewsSuccess(options);
        }
      } catch (err) {
        if (requestId === requestCounterRef.current) {
          const message = err instanceof Error ? err.message : PREVIEWS_COPY.errorBody;
          setPreviewsError(message);
        }
      }
    },
    [
      front,
      side,
      provider,
      state.preferences,
      setPreviewsLoading,
      setPreviewsSuccess,
      setPreviewsError,
    ]
  );

  useEffect(() => {
    if (front && side && state.previewStatus === "idle") {
      void generate(false);
    }
  }, [front, side, state.previewStatus, generate]);

  if (!front || !side) {
    return (
      <AppShell>
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="text-xl font-bold tracking-tight text-ink">
            {PREVIEWS_COPY.missingPhotosHeading}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {PREVIEWS_COPY.missingPhotosBody}
          </p>
          <Link
            href="/capture"
            className="mx-auto inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover sm:w-auto"
          >
            {PREVIEWS_COPY.goToCapture}
          </Link>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            {PREVIEWS_COPY.heading}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">{PREVIEWS_COPY.intro}</p>
          <p className="rounded-xl border border-warn-line bg-warn-soft px-3.5 py-2 text-xs leading-relaxed text-warn-ink">
            <strong>{PREVIEWS_COPY.illustrativeBadge}:</strong>{" "}
            {PREVIEWS_COPY.beardOnlyNote}
          </p>
        </header>

        {state.previewStatus === "loading" && (
          <section aria-live="polite" aria-busy="true" className="flex flex-col gap-4">
            <div className="rounded-2xl border border-line bg-surface p-5 text-center">
              <div
                aria-hidden="true"
                className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-line border-t-accent"
              />
              <h2 className="mt-3 text-sm font-semibold text-ink">
                {PREVIEWS_COPY.loadingHeading}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {PREVIEWS_COPY.loadingBody}
              </p>
            </div>
            <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface/70" />
            <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface/70" />
          </section>
        )}

        {state.previewStatus === "error" && (
          <section
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border border-danger-line bg-danger-soft p-5"
          >
            <h2 className="text-base font-semibold text-danger">
              {PREVIEWS_COPY.errorHeading}
            </h2>
            <p className="text-xs leading-relaxed text-ink">{PREVIEWS_COPY.errorBody}</p>
            {state.previewError && (
              <p className="text-[11px] text-ink-muted">Details: {state.previewError}</p>
            )}
            <button
              type="button"
              onClick={() => void generate(false)}
              className="mt-1 min-h-[44px] w-full rounded-xl bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover sm:w-auto"
            >
              {PREVIEWS_COPY.retryButton}
            </button>
          </section>
        )}

        {state.previewStatus === "success" && (
          <>
            <div className="flex flex-col gap-4">
              {state.previewOptions.map((option) => (
                <PreviewCard
                  key={option.id}
                  option={option}
                  selected={state.selectedPreviewId === option.id}
                  onSelect={() => selectPreview(option.id)}
                />
              ))}
            </div>

            <CheckInPersonList heading={PREVIEWS_COPY.checkInPersonHeading} />

            {provider.isMock && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void generate(true)}
                  className="text-xs font-medium text-ink-muted underline underline-offset-2 transition hover:text-ink"
                >
                  {PREVIEWS_COPY.simulateErrorLabel}
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
              <button
                type="button"
                onClick={() => router.push("/brief")}
                disabled={!state.selectedPreviewId}
                className="min-h-[48px] flex-1 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
              >
                {PREVIEWS_COPY.cta}
              </button>
              <Link
                href="/preferences"
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-line-strong bg-surface px-5 text-sm font-medium text-ink transition hover:bg-paper"
              >
                {PREVIEWS_COPY.back}
              </Link>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
