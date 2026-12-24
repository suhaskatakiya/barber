"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { CheckInPersonList } from "@/components/CheckInPersonList";
import { ConsentGate } from "@/components/ConsentGate";
import { PreviewCard } from "@/components/PreviewCard";
import { PrivacyModeNotice } from "@/components/PrivacyModeNotice";
import { PREVIEWS_COPY } from "@/content/copy";
import { hasRequiredConsent } from "@/lib/consent";
import {
  canRetryVariant,
  computePreviewInputKey,
  createInitialSlots,
  createSlotsFromOptions,
  getAvailableOptions,
  getFailedVariants,
  getVariantLabel,
  isRegularAllowanceExhausted,
  isRegularCapErrorCode,
  isRetryLimitHit,
  PREVIEW_VARIANTS,
  setSlotError,
  setSlotLoading,
  setSlotSuccess,
  type PreviewSlotsState,
} from "@/lib/previewFlow";
import { useAppStore } from "@/lib/store";
import type { PreviewOption, PreviewVariant } from "@/lib/types";

interface PreviewUsage {
  sessionCallsUsed: number;
  maxSessionCalls: number;
  retriesUsed: number;
  retriesRemaining: number;
}

interface PreviewApiSuccess {
  provider: "mock" | "gemini";
  option: Omit<PreviewOption, "sideImageUrl">;
  usage?: PreviewUsage;
}

interface PreviewApiFailure {
  provider?: "mock" | "gemini";
  error?: {
    code?: string;
    message?: string;
  };
  usage?: PreviewUsage;
}

interface PreviewRequestError extends Error {
  code?: string;
  provider?: "mock" | "gemini";
  usage?: PreviewUsage;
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
  const retryInFlightRef = useRef(false);
  const initialTriggeredRef = useRef(false);
  const isMountedRef = useRef(true);

  const { front, side } = state.photos;
  const consentGranted = hasRequiredConsent(state.consent);
  const currentInputKey = computePreviewInputKey(front, state.preferences);
  const allowanceExhausted = isRegularAllowanceExhausted({
    provider: state.previewProvider,
    callsUsed: state.previewCallsUsed,
    retriesUsed: state.previewRetriesUsed,
    quotaExhausted: state.previewQuotaExhausted,
  });

  const [slots, setSlots] = useState<PreviewSlotsState>(() =>
    !state.previewsStale && state.previewOptions.length > 0
      ? createSlotsFromOptions(state.previewOptions)
      : createInitialSlots("idle")
  );
  const [retryingVariant, setRetryingVariant] = useState<PreviewVariant | null>(null);
  const [initialLoading, setInitialLoading] = useState(false);

  const ensureServerSession = useCallback(async () => {
    try {
      await fetch("/api/session", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      // Fallback: POST /api/preview also resolves/sets the HttpOnly session cookie.
    }
  }, []);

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
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          // Send ONLY the front cropped photo; 45° side stays strictly on-device.
          // Session identity is managed via server-issued HttpOnly cookie (never trusted from body).
          body: JSON.stringify({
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
        const error = new Error(
          err instanceof Error && err.name === "AbortError"
            ? "Preview generation timed out after 30 seconds. Please try again."
            : PREVIEWS_COPY.errorBody
        ) as PreviewRequestError;
        error.code =
          err instanceof Error && err.name === "AbortError" ? "timeout" : undefined;
        throw error;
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
        ) as PreviewRequestError;
        err.code = payload.error?.code;
        err.provider = payload.provider;
        err.usage = payload.usage;
        throw err;
      }

      return payload;
    },
    [front, state.consent, state.preferences]
  );

  const syncStoreFromSlots = useCallback(
    (
      nextSlots: PreviewSlotsState,
      meta: {
        provider: "mock" | "gemini";
        inputKey: string | null;
        callsUsed?: number;
        retriesUsed?: number;
        quotaExhausted?: boolean;
        fallbackErrorMessage?: string;
      }
    ) => {
      const available = getAvailableOptions(nextSlots);
      if (available.length > 0) {
        setPreviewsSuccess({
          options: available,
          provider: meta.provider,
          inputKey: meta.inputKey,
          callsUsed: meta.callsUsed,
          retriesUsed: meta.retriesUsed,
          quotaExhausted: meta.quotaExhausted,
        });
        return;
      }

      const firstFailed = getFailedVariants(nextSlots)[0];
      const message =
        (firstFailed ? nextSlots[firstFailed].error : null) ||
        meta.fallbackErrorMessage ||
        PREVIEWS_COPY.errorBody;

      setPreviewsError({
        message,
        provider: meta.provider,
        inputKey: meta.inputKey,
        callsUsed: meta.callsUsed,
        retriesUsed: meta.retriesUsed,
        quotaExhausted: meta.quotaExhausted,
      });
    },
    [setPreviewsSuccess, setPreviewsError]
  );

  const generateInitial = useCallback(
    async (opts: { simulateError?: boolean } = {}) => {
      if (!front || !side) return;
      const simulateError = opts.simulateError === true;

      const requestId = ++requestCounterRef.current;
      retryInFlightRef.current = false;
      setRetryingVariant(null);
      setInitialLoading(true);
      setPreviewsLoading();

      const loadingSlots = createInitialSlots("loading");
      setSlots(loadingSlots);

      let nextSlots = loadingSlots;
      let detectedProvider: "mock" | "gemini" = state.previewProvider;
      let latestUsage: PreviewUsage | undefined;
      let hitRegularCap = state.previewQuotaExhausted;
      let lastErrorMessage = PREVIEWS_COPY.errorBody;

      // Bootstrap the server-managed HttpOnly cookie once before firing both
      // parallel preview requests so Option A and Option B share one session.
      await ensureServerSession();
      if (!isMountedRef.current || requestId !== requestCounterRef.current) return;

      // Initial generation sends up to 2 regular calls (Option A + Option B).
      const results = await Promise.allSettled(
        PREVIEW_VARIANTS.map((variant) =>
          requestVariant(variant, { isRetry: false, simulateError })
        )
      );

      if (!isMountedRef.current || requestId !== requestCounterRef.current) return;

      results.forEach((result, index) => {
        const variant = PREVIEW_VARIANTS[index];
        if (result.status === "fulfilled") {
          detectedProvider = result.value.provider;
          latestUsage = result.value.usage ?? latestUsage;
          nextSlots = setSlotSuccess(nextSlots, variant, {
            ...result.value.option,
            // Attach 45° side photo strictly in memory as barber reference.
            sideImageUrl: side.dataUrl,
          });
        } else {
          const reason = result.reason as PreviewRequestError;
          lastErrorMessage = reason?.message || PREVIEWS_COPY.errorBody;
          if (reason?.provider) detectedProvider = reason.provider;
          if (reason?.usage) latestUsage = reason.usage;
          if (detectedProvider !== "mock" && isRegularCapErrorCode(reason?.code)) {
            hitRegularCap = true;
          }
          nextSlots = setSlotError(
            nextSlots,
            variant,
            lastErrorMessage,
            reason?.code ?? null
          );
        }
      });

      setSlots(nextSlots);
      setInitialLoading(false);
      syncStoreFromSlots(nextSlots, {
        provider: detectedProvider,
        inputKey: currentInputKey,
        callsUsed: latestUsage?.sessionCallsUsed,
        retriesUsed: latestUsage?.retriesUsed,
        quotaExhausted: hitRegularCap,
        fallbackErrorMessage: lastErrorMessage,
      });
    },
    [
      front,
      side,
      currentInputKey,
      ensureServerSession,
      requestVariant,
      state.previewProvider,
      state.previewQuotaExhausted,
      setPreviewsLoading,
      syncStoreFromSlots,
    ]
  );

  const retrySingleVariant = useCallback(
    async (variant: PreviewVariant) => {
      if (!front || !side) return;
      if (state.previewsStale) return;
      if (retryInFlightRef.current) return;
      if (
        !canRetryVariant(slots, variant, {
          provider: state.previewProvider,
          retriesUsed: state.previewRetriesUsed,
          retryInFlight: retryInFlightRef.current,
          quotaExhausted: state.previewQuotaExhausted,
        })
      ) {
        return;
      }

      // Synchronous lock prevents duplicate clicks or concurrent retries before re-render.
      retryInFlightRef.current = true;
      setRetryingVariant(variant);
      const requestId = ++requestCounterRef.current;

      const loadingSlots = setSlotLoading(slots, variant);
      setSlots(loadingSlots);

      let nextSlots = loadingSlots;
      let detectedProvider: "mock" | "gemini" = state.previewProvider;
      let latestCallsUsed = state.previewCallsUsed;
      let latestRetriesUsed = state.previewRetriesUsed;
      let hitRegularCap = state.previewQuotaExhausted;
      let lastErrorMessage = PREVIEWS_COPY.errorBody;

      try {
        const result = await requestVariant(variant, {
          isRetry: true,
          simulateError: false,
        });

        if (!isMountedRef.current || requestId !== requestCounterRef.current) return;

        detectedProvider = result.provider;
        latestCallsUsed = result.usage?.sessionCallsUsed ?? latestCallsUsed;
        latestRetriesUsed =
          result.usage?.retriesUsed ??
          (detectedProvider === "mock" ? latestRetriesUsed : latestRetriesUsed + 1);

        nextSlots = setSlotSuccess(nextSlots, variant, {
          ...result.option,
          // Attach 45° side photo strictly in memory as barber reference.
          sideImageUrl: side.dataUrl,
        });
      } catch (err) {
        if (!isMountedRef.current || requestId !== requestCounterRef.current) return;

        const reason = err as PreviewRequestError;
        lastErrorMessage = reason?.message || PREVIEWS_COPY.errorBody;
        if (reason?.provider) detectedProvider = reason.provider;
        if (reason?.usage) {
          latestCallsUsed = reason.usage.sessionCallsUsed;
          latestRetriesUsed = reason.usage.retriesUsed;
        } else if (detectedProvider !== "mock") {
          // Conservatively count a client-side timeout/network failure on a live retry.
          latestRetriesUsed = Math.max(latestRetriesUsed + 1, 1);
        }
        if (detectedProvider !== "mock" && isRegularCapErrorCode(reason?.code)) {
          hitRegularCap = true;
        }

        nextSlots = setSlotError(
          nextSlots,
          variant,
          lastErrorMessage,
          reason?.code ?? null
        );
      } finally {
        if (isMountedRef.current && requestId === requestCounterRef.current) {
          retryInFlightRef.current = false;
          setRetryingVariant(null);
        }
      }

      setSlots(nextSlots);
      syncStoreFromSlots(nextSlots, {
        provider: detectedProvider,
        inputKey: currentInputKey,
        callsUsed: latestCallsUsed,
        retriesUsed: latestRetriesUsed,
        quotaExhausted: hitRegularCap,
        fallbackErrorMessage: lastErrorMessage,
      });
    },
    [
      front,
      side,
      slots,
      currentInputKey,
      requestVariant,
      state.previewsStale,
      state.previewProvider,
      state.previewCallsUsed,
      state.previewRetriesUsed,
      state.previewQuotaExhausted,
      syncStoreFromSlots,
    ]
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (
      consentGranted &&
      front &&
      side &&
      state.previewStatus === "idle" &&
      !allowanceExhausted &&
      !initialTriggeredRef.current
    ) {
      initialTriggeredRef.current = true;
      void generateInitial({ simulateError: false });
    }
  }, [
    consentGranted,
    front,
    side,
    state.previewStatus,
    allowanceExhausted,
    generateInitial,
  ]);

  if (!consentGranted) {
    return (
      <ConsentGate>
        <div />
      </ConsentGate>
    );
  }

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

  const availableOptions = state.previewsStale ? [] : getAvailableOptions(slots);
  const failedVariants = state.previewsStale ? [] : getFailedVariants(slots);
  const hasPartialSuccess = availableOptions.length > 0 && failedVariants.length > 0;
  const retryLimitHit = isRetryLimitHit({
    provider: state.previewProvider,
    retriesUsed: state.previewRetriesUsed,
    slots,
    quotaExhausted: state.previewQuotaExhausted,
  });
  const showOneRetryHint =
    state.previewProvider !== "mock" && failedVariants.length > 1 && !retryLimitHit;
  const allFailed =
    !initialLoading &&
    !state.previewsStale &&
    availableOptions.length === 0 &&
    failedVariants.length > 0;
  const showAllowanceExhaustedView =
    !initialLoading &&
    allowanceExhausted &&
    (state.previewsStale ||
      (availableOptions.length === 0 && failedVariants.length === 0));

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
          <PrivacyModeNotice compact />
        </header>

        {initialLoading && (
          <section aria-live="polite" aria-busy="true" className="flex flex-col gap-4">
            <div className="rounded-2xl border border-line bg-surface p-5 text-center shadow-xs">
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
            {[0, 1].map((idx) => (
              <div
                key={idx}
                aria-hidden="true"
                className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4"
              >
                <div className="h-4 w-32 animate-pulse rounded bg-paper" />
                <div className="grid grid-cols-2 gap-2">
                  <div className="aspect-[3/4] animate-pulse rounded-xl bg-paper" />
                  <div className="aspect-[3/4] animate-pulse rounded-xl bg-paper" />
                </div>
                <div className="h-11 w-full animate-pulse rounded-xl bg-paper" />
              </div>
            ))}
          </section>
        )}

        {showAllowanceExhaustedView && (
          <section
            role="status"
            aria-live="polite"
            className="flex flex-col gap-4 rounded-2xl border border-warn-line bg-warn-soft p-5"
          >
            <div className="flex flex-col gap-1.5">
              <h2 className="text-base font-semibold text-warn-ink">
                {PREVIEWS_COPY.allowanceExhaustedHeading}
              </h2>
              <p className="text-xs leading-relaxed text-ink">
                {PREVIEWS_COPY.allowanceExhaustedBody}
              </p>
              {state.previewsStale && (
                <p className="text-xs font-medium text-warn-ink">
                  {PREVIEWS_COPY.staleEditedNotice}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={() => router.push("/brief")}
                className="min-h-[48px] flex-1 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover"
              >
                {PREVIEWS_COPY.continueToBriefCta}
              </button>
              <Link
                href="/preferences"
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-line-strong bg-surface px-5 text-sm font-medium text-ink transition hover:bg-paper"
              >
                {PREVIEWS_COPY.back}
              </Link>
            </div>
          </section>
        )}

        {!initialLoading && !showAllowanceExhaustedView && (
          <>
            {allFailed && (
              <div
                role="alert"
                className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
              >
                {PREVIEWS_COPY.errorHeading}
                {showOneRetryHint ? ` — ${PREVIEWS_COPY.oneRetryHint}` : ""}
              </div>
            )}

            {hasPartialSuccess && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-warn-line bg-warn-soft px-3.5 py-2.5 text-xs leading-relaxed text-warn-ink"
              >
                {PREVIEWS_COPY.partialErrorNotice}
              </div>
            )}

            <div className="flex flex-col gap-4">
              {PREVIEW_VARIANTS.map((variant) => {
                const slot = slots[variant];
                const label = getVariantLabel(variant);

                if (slot.status === "success" && slot.option) {
                  return (
                    <PreviewCard
                      key={slot.option.id}
                      option={slot.option}
                      selected={state.selectedPreviewId === slot.option.id}
                      onSelect={() => selectPreview(slot.option!.id)}
                    />
                  );
                }

                if (slot.status === "loading") {
                  return (
                    <section
                      key={variant}
                      aria-live="polite"
                      aria-busy="true"
                      className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface p-6 text-center"
                    >
                      <div
                        aria-hidden="true"
                        className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-accent"
                      />
                      <p className="text-sm font-semibold text-ink">
                        {PREVIEWS_COPY.retryingLabel} ({label})
                      </p>
                    </section>
                  );
                }

                if (slot.status === "error") {
                  const isConsentRequired = slot.errorCode === "consent_required";
                  const isRetryingThis = retryingVariant === variant;
                  const canRetryThis =
                    !isConsentRequired &&
                    canRetryVariant(slots, variant, {
                      provider: state.previewProvider,
                      retriesUsed: state.previewRetriesUsed,
                      retryInFlight: retryingVariant !== null,
                      quotaExhausted: state.previewQuotaExhausted,
                    });

                  return (
                    <section
                      key={variant}
                      role="alert"
                      aria-label={PREVIEWS_COPY.failedOptionHeading(label)}
                      className="flex flex-col gap-3 rounded-2xl border border-danger-line bg-danger-soft p-5"
                    >
                      <h2 className="text-base font-semibold text-danger">
                        {PREVIEWS_COPY.failedOptionHeading(label)}
                      </h2>
                      <p className="text-xs leading-relaxed text-ink">
                        {slot.error || PREVIEWS_COPY.errorBody}
                      </p>
                      {isConsentRequired ? (
                        <Link
                          href="/start"
                          className="mt-1 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover sm:w-auto"
                        >
                          Confirm consent on /start
                        </Link>
                      ) : retryLimitHit ? (
                        <p className="text-xs font-medium text-ink-muted">
                          {PREVIEWS_COPY.retryExhaustedNote}
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void retrySingleVariant(variant)}
                          disabled={!canRetryThis}
                          className="mt-1 min-h-[44px] w-full rounded-xl bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                        >
                          {isRetryingThis
                            ? PREVIEWS_COPY.retryingLabel
                            : PREVIEWS_COPY.retryOptionLabel(label)}
                        </button>
                      )}
                    </section>
                  );
                }

                return null;
              })}
            </div>

            {allFailed && (
              <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
                <button
                  type="button"
                  onClick={() => router.push("/brief")}
                  className="min-h-[48px] flex-1 rounded-xl border border-line-strong bg-surface px-5 text-sm font-semibold text-ink transition hover:bg-paper"
                >
                  {PREVIEWS_COPY.continueToBriefCta}
                </button>
                <Link
                  href="/preferences"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-line-strong bg-surface px-5 text-sm font-medium text-ink transition hover:bg-paper"
                >
                  {PREVIEWS_COPY.back}
                </Link>
              </div>
            )}

            {availableOptions.length > 0 && (
              <>
                <CheckInPersonList heading={PREVIEWS_COPY.checkInPersonHeading} />

                {state.previewProvider === "mock" && failedVariants.length === 0 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void generateInitial({ simulateError: true })}
                      className="inline-flex min-h-[44px] items-center px-2 text-xs font-medium text-ink-muted underline underline-offset-2 transition hover:text-ink"
                    >
                      {PREVIEWS_COPY.simulateErrorLabel}
                    </button>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
                  <button
                    type="button"
                    onClick={() => router.push("/brief")}
                    disabled={!state.selectedPreviewId || retryingVariant !== null}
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
          </>
        )}
      </div>
    </AppShell>
  );
}
