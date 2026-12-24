"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { PrivacyModeNotice } from "@/components/PrivacyModeNotice";
import { PRIVACY_DISCLOSURE_COPY, START_COPY } from "@/content/copy";
import { getRegionConfig } from "@/lib/region";
import { useAppStore } from "@/lib/store";

export default function StartPage() {
  const router = useRouter();
  const { state, setConsent } = useAppStore();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const region = getRegionConfig(state.region);
  const { isAdult18Plus, briefOnlyConsent, marketingPhotoConsent } = state.consent;

  async function revokeServerConsentIfNeeded(nextAdult: boolean, nextBrief: boolean) {
    if (nextAdult && nextBrief) return;
    try {
      await fetch("/api/consent", {
        method: "DELETE",
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      // Non-fatal: server session check still enforces consent before preview generation.
    }
  }

  async function handleContinue(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdult18Plus || !briefOnlyConsent) {
      setError(START_COPY.validationError);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      // Bind required consent acknowledgement to the server-managed HttpOnly session.
      // Optional marketing consent is deliberately NOT sent here.
      const response = await fetch("/api/consent", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isAdult18Plus: true,
          briefOnlyConsent: true,
        }),
      });

      if (!response.ok) {
        let message =
          "Could not record your consent right now. Please refresh and try again.";
        try {
          const payload = (await response.json()) as { error?: { message?: string } };
          if (payload?.error?.message) {
            message = payload.error.message;
          }
        } catch {
          // Keep friendly fallback error message
        }
        setError(message);
        return;
      }

      router.push("/capture");
    } catch {
      setError(
        "Could not reach the server to record your consent. Please check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <form onSubmit={handleContinue} className="flex flex-col gap-6" noValidate>
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            {START_COPY.heading}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">{START_COPY.intro}</p>
        </header>

        <PrivacyModeNotice />

        <section
          aria-label={START_COPY.privacyBannerTitle}
          className="rounded-2xl border border-line bg-surface p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
              {START_COPY.privacyBannerTitle}
            </p>
            <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink">
              {region.privacyLabel}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink">{region.privacySummary}</p>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
            {PRIVACY_DISCLOSURE_COPY.legalPendingNote}
          </p>
        </section>

        <div className="flex flex-col gap-3">
          <label className="flex min-h-[56px] cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong">
            <input
              type="checkbox"
              checked={isAdult18Plus}
              onChange={(event) => {
                const checked = event.target.checked;
                setConsent({ isAdult18Plus: checked });
                if (!checked) void revokeServerConsentIfNeeded(checked, briefOnlyConsent);
                if (error) setError(null);
              }}
              required
              className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
            />
            <span className="text-sm font-medium text-ink">
              {START_COPY.ageLabel}{" "}
              <span className="text-xs font-normal text-ink-muted">(Required)</span>
            </span>
          </label>

          <label className="flex min-h-[64px] cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong">
            <input
              type="checkbox"
              checked={briefOnlyConsent}
              onChange={(event) => {
                const checked = event.target.checked;
                setConsent({ briefOnlyConsent: checked });
                if (!checked) void revokeServerConsentIfNeeded(isAdult18Plus, checked);
                if (error) setError(null);
              }}
              required
              className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
            />
            <span className="flex flex-col gap-1">
              <span className="text-sm font-medium text-ink">
                {START_COPY.coreConsentLabel}{" "}
                <span className="text-xs font-normal text-ink-muted">(Required)</span>
              </span>
              <span className="text-xs leading-relaxed text-ink-muted">
                {START_COPY.coreConsentHelp}
              </span>
            </span>
          </label>

          <label className="flex min-h-[64px] cursor-pointer items-start gap-3 rounded-2xl border border-dashed border-line-strong bg-paper p-4 transition hover:border-ink">
            <input
              type="checkbox"
              checked={marketingPhotoConsent}
              onChange={(event) =>
                setConsent({ marketingPhotoConsent: event.target.checked })
              }
              className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
            />
            <span className="flex flex-col gap-1">
              <span className="text-sm font-medium text-ink">
                {START_COPY.marketingLabel}
              </span>
              <span className="text-xs leading-relaxed text-ink-muted">
                {START_COPY.marketingHelp}
              </span>
            </span>
          </label>
        </div>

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
            type="submit"
            disabled={submitting}
            className="min-h-[48px] flex-1 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-60"
          >
            {submitting ? "Saving consent…" : START_COPY.cta}
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-line-strong bg-surface px-5 text-sm font-medium text-ink transition hover:bg-paper"
          >
            {START_COPY.back}
          </Link>
        </div>
      </form>
    </AppShell>
  );
}
