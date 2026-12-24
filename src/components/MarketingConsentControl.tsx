"use client";

import Link from "next/link";
import { useState } from "react";
import { MARKETING_CONSENT_COPY } from "@/content/legal";
import { useAppStore } from "@/lib/store";

/**
 * Standalone, revocable optional marketing consent control accessible outside /start.
 * Never alters 18+ or brief-only essential consent.
 */
export function MarketingConsentControl() {
  const { state, setConsent } = useAppStore();
  const [feedback, setFeedback] = useState<string | null>(null);

  const granted = state.consent.marketingPhotoConsent;

  function handleToggle(nextValue: boolean) {
    setConsent({ marketingPhotoConsent: nextValue });
    setFeedback(
      nextValue
        ? MARKETING_CONSENT_COPY.grantedFeedback
        : MARKETING_CONSENT_COPY.revokedFeedback
    );
  }

  return (
    <section
      id="marketing-consent"
      aria-labelledby="marketing-consent-heading"
      className="flex flex-col gap-3 rounded-2xl border border-dashed border-line-strong bg-paper p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="marketing-consent-heading"
          className="text-base font-semibold tracking-tight text-ink"
        >
          {MARKETING_CONSENT_COPY.heading}
        </h2>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            granted
              ? "border border-accent/25 bg-accent-soft text-accent"
              : "border border-line bg-surface text-ink-muted"
          }`}
        >
          {granted
            ? MARKETING_CONSENT_COPY.statusGranted
            : MARKETING_CONSENT_COPY.statusNotGranted}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-ink-muted">
        {MARKETING_CONSENT_COPY.description}
      </p>

      <label className="flex min-h-[52px] cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-3.5 transition hover:border-line-strong">
        <input
          type="checkbox"
          checked={granted}
          onChange={(event) => handleToggle(event.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
        />
        <span className="text-sm font-medium text-ink">
          {MARKETING_CONSENT_COPY.grantLabel}
        </span>
      </label>

      {granted && (
        <button
          type="button"
          onClick={() => handleToggle(false)}
          className="min-h-[44px] w-full rounded-xl border border-danger-line bg-danger-soft px-4 text-sm font-semibold text-danger transition hover:bg-danger/10 sm:w-auto"
        >
          {MARKETING_CONSENT_COPY.revokeButton}
        </button>
      )}

      {feedback && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-accent/25 bg-accent-soft px-3.5 py-2 text-xs font-medium text-accent"
        >
          {feedback}
        </p>
      )}

      <p className="text-[11px] leading-relaxed text-ink-muted">
        {MARKETING_CONSENT_COPY.persistenceNote} {MARKETING_CONSENT_COPY.startNote}{" "}
        <Link href="/start" className="font-medium text-ink underline underline-offset-2">
          Manage essential consent on /start
        </Link>
        .
      </p>
    </section>
  );
}
