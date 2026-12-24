"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CheckInPersonList } from "@/components/CheckInPersonList";
import { BeardPreviewVisual } from "@/components/PreviewCard";
import { BRAND_NAME } from "@/config/brand";
import { BRIEF_COPY } from "@/content/copy";
import { buildBarberBrief } from "@/lib/brief";
import { useAppStore } from "@/lib/store";

export default function BriefPage() {
  const router = useRouter();
  const { state, deletePhotos, resetAll } = useAppStore();

  const selectedPreview = state.previewsStale
    ? null
    : (state.previewOptions.find((opt) => opt.id === state.selectedPreviewId) ??
      state.previewOptions[0] ??
      null);

  const hasContent = Boolean(
    selectedPreview || (state.photos.front && state.photos.side)
  );
  const brief = buildBarberBrief(state.preferences, selectedPreview);

  function handlePrint() {
    window.print();
  }

  function handleDeletePhotos() {
    deletePhotos();
    router.push("/capture");
  }

  function handleStartOver() {
    resetAll();
    router.push("/");
  }

  if (!hasContent) {
    return (
      <AppShell>
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="text-xl font-bold tracking-tight text-ink">
            {BRIEF_COPY.emptyHeading}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">{BRIEF_COPY.emptyBody}</p>
          <Link
            href="/start"
            className="mx-auto inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover sm:w-auto"
          >
            {BRIEF_COPY.emptyCta}
          </Link>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell maxWidth="wide">
      <div className="flex flex-col gap-5">
        <div className="no-print flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={handlePrint}
            className="min-h-[46px] w-full rounded-xl bg-accent px-4 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-accent-hover sm:flex-1"
          >
            {BRIEF_COPY.printButton}
          </button>
          <div className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2 sm:flex">
            <button
              type="button"
              onClick={handleDeletePhotos}
              className="min-h-[46px] rounded-xl border border-danger-line bg-danger-soft px-3 text-xs font-semibold text-danger transition hover:bg-danger/10 sm:px-4 sm:text-sm sm:whitespace-nowrap"
            >
              {BRIEF_COPY.deletePhotosButton}
            </button>
            <button
              type="button"
              onClick={handleStartOver}
              className="min-h-[46px] rounded-xl border border-line-strong bg-surface px-3 text-xs font-medium text-ink transition hover:bg-paper sm:px-4 sm:text-sm sm:whitespace-nowrap"
            >
              {BRIEF_COPY.startOverButton}
            </button>
          </div>
        </div>

        <article className="print-surface flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-xs print:gap-3 print:border-0">
          <header className="flex flex-col gap-1 border-b border-line pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wider text-accent uppercase">
                {BRAND_NAME} · {BRIEF_COPY.heading}
              </p>
              <span className="print-preserve-bg inline-flex items-center rounded-full border border-warn-line bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn-ink">
                {BRIEF_COPY.illustrativeBadge}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">{brief.title}</h1>
            <p className="text-xs text-ink-muted">{BRIEF_COPY.subtitle}</p>
          </header>

          {selectedPreview ? (
            <section
              aria-label={selectedPreview.title}
              className="print-avoid-break flex flex-col gap-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  {selectedPreview.title}
                </h2>
                <span className="text-[11px] text-ink-muted">
                  {brief.illustrativeLabel}
                </span>
              </div>
              <BeardPreviewVisual option={selectedPreview} compact />
            </section>
          ) : (
            state.previewsStale && (
              <p
                role="status"
                aria-live="polite"
                className="print-avoid-break rounded-xl border border-warn-line bg-warn-soft px-3.5 py-2.5 text-xs leading-relaxed text-warn-ink"
              >
                {BRIEF_COPY.stalePreviewOmittedNote}
              </p>
            )
          )}

          <section
            aria-labelledby="brief-instruction-heading"
            className="print-avoid-break print-preserve-bg rounded-xl border border-accent/25 bg-accent-soft p-3.5"
          >
            <h2
              id="brief-instruction-heading"
              className="text-xs font-semibold tracking-wide text-accent uppercase"
            >
              {BRIEF_COPY.instructionHeading}
            </h2>
            <ol className="mt-2 flex flex-col gap-1.5 text-sm leading-snug text-ink">
              {brief.instructionLines.map((line, index) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="mt-0.5 font-mono text-xs font-bold text-accent">
                    {index + 1}.
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </section>

          <section
            aria-labelledby="brief-terms-heading"
            className="print-avoid-break flex flex-col gap-2"
          >
            <h2
              id="brief-terms-heading"
              className="text-sm font-semibold tracking-tight text-ink"
            >
              {BRIEF_COPY.termsHeading}
            </h2>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 print:grid-cols-2">
              {brief.terms.map((row) => (
                <div
                  key={row.label}
                  className="rounded-xl border border-line bg-paper p-2.5"
                >
                  <dt className="text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                    {row.label}
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-ink">{row.value}</dd>
                  <dd className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                    {row.description}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section
            aria-labelledby="brief-notes-heading"
            className="print-avoid-break rounded-xl border border-line bg-paper p-3"
          >
            <h2
              id="brief-notes-heading"
              className="text-xs font-semibold tracking-wide text-ink uppercase"
            >
              {BRIEF_COPY.notesHeading}
            </h2>
            <p className="mt-1 text-sm whitespace-pre-wrap text-ink">
              {brief.notes || BRIEF_COPY.noNotes}
            </p>
          </section>

          <CheckInPersonList
            heading={BRIEF_COPY.checkInPersonHeading}
            items={brief.checkInPersonItems}
            compact
          />

          <footer className="print-avoid-break border-t border-line pt-2.5 text-[11px] leading-relaxed text-ink-muted">
            {BRIEF_COPY.disclaimer}
          </footer>
        </article>

        <div className="no-print">
          <Link
            href="/previews"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition hover:bg-paper"
          >
            {BRIEF_COPY.back}
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
