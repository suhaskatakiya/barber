import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { TERMS_PAGE_COPY } from "@/content/legal";

export default function TermsPage() {
  return (
    <AppShell maxWidth="wide">
      <article className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="text-xs font-semibold tracking-wider text-accent uppercase">
            {TERMS_PAGE_COPY.eyebrow}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {TERMS_PAGE_COPY.title}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {TERMS_PAGE_COPY.intro}
          </p>
        </header>

        <section
          aria-labelledby="terms-placeholders-heading"
          className="rounded-2xl border border-warn-line bg-warn-soft p-4"
        >
          <h2
            id="terms-placeholders-heading"
            className="text-sm font-semibold text-warn-ink"
          >
            {TERMS_PAGE_COPY.placeholdersHeading}
          </h2>
          <dl className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {TERMS_PAGE_COPY.placeholders.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-warn-line/70 bg-surface px-3 py-2"
              >
                <dt className="text-[11px] font-semibold text-ink-muted uppercase">
                  {item.label}
                </dt>
                <dd className="mt-0.5 text-xs font-medium text-ink">{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="flex flex-col gap-3">
          {TERMS_PAGE_COPY.sections.map((section) => (
            <section
              key={section.title}
              className="rounded-2xl border border-line bg-surface p-4"
            >
              <h2 className="text-base font-semibold tracking-tight text-ink">
                {section.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            href="/privacy"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition hover:bg-paper"
          >
            {TERMS_PAGE_COPY.privacyLinkLabel}
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition hover:bg-paper"
          >
            {TERMS_PAGE_COPY.backHomeLabel}
          </Link>
        </div>
      </article>
    </AppShell>
  );
}
