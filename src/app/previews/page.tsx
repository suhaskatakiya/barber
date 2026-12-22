"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { CheckInPersonList } from "@/components/CheckInPersonList";
import { PreviewCard } from "@/components/PreviewCard";
import { PREVIEWS_COPY } from "@/content/copy";
import { useAppStore } from "@/lib/store";
import type { PreviewOption, PreviewVariant } from "@/lib/types";

interface PreviewApiSuccess {
  provider: "mock" | "gemini";
  option: Omit<PreviewOption, "sideImageUrl">;
  usage?: {
    sessionCallsUsed: number;
    maxSessionCalls: number;
    retriesUsed: number;
    retriesRemaining: number;
  };
}

interface PreviewApiFailure {
  provider?: "mock" | "gemini";
  error?: {
    code?: string;
    message?: string;
  };
  usage?: {
    sessionCallsUsed: number;
    maxSessionCalls: number;
    retriesUsed: number;
    retriesRemaining: number;
  };
}

const CLIENT_REQUEST_TIMEOUT_MS = 32_000;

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
  const [cachedOptions, setCachedOptions] = useState<
    Partial<Record<PreviewVariant, PreviewOption>>
  >({});
  const [failedVariants, setFailedVariants] = useState<PreviewVariant[]>([]);

  const { front, side } = state.photos;

  const requestVariant = useCallback(
    async (
      variant: PreviewVariant,
      opts: { isRetry: boolean; simulateError: boolean }
    ): Promise<PreviewApiSuccess> => {
      if (!front) {
        throw new Error(PREVIEWS_COPY.missingPhotosBody);
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), CLIENT_REQUEST_TIMEOUT_MS);

      let response: Response;
      try {
        response = await fetch("/api/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          // Send ONLY the front cropped photo; 45° side stays strictly on-device.
          body: JSON.stringify({
            sessionId: state.sessionId,
            consent: {
              isAdult18Plus: state.consent.isAdult18Plus,
              briefOnlyConsent: state.consent.briefOnlyConsent,
            },
            optionVariant: variant,
            isRetry: opts.isRetry,
            simulateError: opts.simulateError,
            frontPhoto: {
              dataUrl: front.dataUrl,
              width: front.width,
              height: front.height,
            },
            preferences: state.preferences,
          }),
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          throw new Error(
            "Preview generation timed out after 30 seconds. Please try again."
          );
        }
        throw new Error(PREVIEWS_COPY.errorBody);
      } finally {
        clearTimeout(timer);
      }

      let payload: PreviewApiSuccess & PreviewApiFailure;
      try {
        payload = (await response.json()) as PreviewApiSuccess & PreviewApiFailure;
      } catch {
        throw new Error(PREVIEWS_COPY.errorBody);
      }

      if (!response.ok || !payload.option) {
        const err = new Error(
          payload.error?.message || PREVIEWS_COPY.errorBody
        ) as Error & {
          provider?: "mock" | "gemini";
          usage?: PreviewApiFailure["usage"];
        };
        err.provider = payload.provider;
        err.usage = payload.usage;
        throw err;
      }

      return payload;
    },
    [front, state.sessionId, state.consent, state.preferences]
  );

  const generate = useCallback(
    async (opts: { simulateError?: boolean; isRetry?: boolean } = {}) => {
      if (!front || !side) return;
      const simulateError = opts.simulateError === true;
      const isRetry = opts.isRetry === true;

      const requestId = ++requestCounterRef.current;
      setPreviewsLoading();

      const variantsToFetch: PreviewVariant[] =
        isRetry && failedVariants.length > 0 ? failedVariants : ["primary", "softer"];

      const workingOptions: Partial<Record<PreviewVariant, PreviewOption>> = isRetry
        ? { ...cachedOptions }
        : {};
      const nextFailed: PreviewVariant[] = [];
      let detectedProvider: "mock" | "gemini" = state.previewProvider;
      let latestUsage: PreviewApiSuccess["usage"] | undefined;
      let lastErrorMessage = PREVIEWS_COPY.errorBody;

      // Option A + Option B (2 regular calls max; retry calls only the failed variant).
      const results = await Promise.allSettled(
        variantsToFetch.map((variant) =>
          requestVariant(variant, { isRetry, simulateError })
        )
      );

      if (requestId !== requestCounterRef.current) return;

      results.forEach((result, index) => {
        const variant = variantsToFetch[index];
        if (result.status === "fulfilled") {
          detectedProvider = result.value.provider;
          latestUsage = result.value.usage ?? latestUsage;
          workingOptions[variant] = {
            ...result.value.option,
            // Attach 45° side photo strictly in memory as barber reference.
            sideImageUrl: side.dataUrl,
          };
        } else {
          nextFailed.push(variant);
          const reason = result.reason as Error & {
            provider?: "mock" | "gemini";
            usage?: PreviewApiFailure["usage"];
          };
          lastErrorMessage = reason?.message || PREVIEWS_COPY.errorBody;
          if (reason?.provider) detectedProvider = reason.provider;
          if (reason?.usage) latestUsage = reason.usage;
        }
      });

      setCachedOptions(workingOptions);
      setFailedVariants(nextFailed);

      const orderedOptions: PreviewOption[] = [];
      if (workingOptions.primary) orderedOptions.push(workingOptions.primary);
      if (workingOptions.softer) orderedOptions.push(workingOptions.softer);

      if (nextFailed.length > 0 || orderedOptions.length === 0) {
        setPreviewsError({
          message: lastErrorMessage,
          provider: detectedProvider,
          callsUsed: latestUsage?.sessionCallsUsed,
          retriesUsed: latestUsage?.retriesUsed,
        });
        return;
      }

      setPreviewsSuccess({
        options: orderedOptions,
        provider: detectedProvider,
        callsUsed: latestUsage?.sessionCallsUsed,
        retriesUsed: latestUsage?.retriesUsed,
      });
    },
    [
      front,
      side,
      cachedOptions,
      failedVariants,
      requestVariant,
      state.previewProvider,
      setPreviewsLoading,
      setPreviewsSuccess,
      setPreviewsError,
    ]
  );

  useEffect(() => {
    if (front && side && state.previewStatus === "idle") {
      void generate({ isRetry: false, simulateError: false });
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

  const canRetry = state.previewProvider === "mock" || state.previewRetriesUsed < 1;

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
            <p className="text-xs leading-relaxed text-ink">
              {state.previewError || PREVIEWS_COPY.errorBody}
            </p>
            {canRetry ? (
              <button
                type="button"
                onClick={() => void generate({ isRetry: true, simulateError: false })}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover sm:w-auto"
              >
                {PREVIEWS_COPY.retryButton}
              </button>
            ) : (
              <p className="text-xs font-medium text-ink-muted">
                {PREVIEWS_COPY.retryExhaustedNote}
              </p>
            )}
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

            {state.previewProvider === "mock" && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void generate({ isRetry: false, simulateError: true })}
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
