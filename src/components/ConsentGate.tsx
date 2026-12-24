"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { CONSENT_GATE_COPY } from "@/content/copy";
import { hasRequiredConsent } from "@/lib/consent";
import { useAppStore } from "@/lib/store";

/**
 * Prevents directly accessing /capture, /preferences, or /previews before
 * confirming 18+ age and brief-only consent on /start.
 */
export function ConsentGate({ children }: { children: ReactNode }) {
  const { state } = useAppStore();

  if (!hasRequiredConsent(state.consent)) {
    return (
      <AppShell>
        <section
          role="alert"
          aria-labelledby="consent-gate-heading"
          className="flex flex-col gap-4 rounded-2xl border border-warn-line bg-warn-soft p-6 text-center"
        >
          <h1
            id="consent-gate-heading"
            className="text-xl font-bold tracking-tight text-ink"
          >
            {CONSENT_GATE_COPY.heading}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {CONSENT_GATE_COPY.body}
          </p>
          <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse sm:justify-center">
            <Link
              href="/start"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              {CONSENT_GATE_COPY.cta}
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-line-strong bg-surface px-5 text-sm font-medium text-ink transition hover:bg-paper"
            >
              {CONSENT_GATE_COPY.homeLink}
            </Link>
          </div>
        </section>
      </AppShell>
    );
  }

  return <>{children}</>;
}
