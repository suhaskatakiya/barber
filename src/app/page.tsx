import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { LANDING_COPY } from "@/content/copy";

export default function LandingPage() {
  return (
    <AppShell>
      <div className="flex flex-col gap-7 sm:gap-8">
        <section className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-xs sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold tracking-wider text-accent uppercase">
              {LANDING_COPY.eyebrow}
            </p>
            <span className="rounded-full border border-warn-line bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn-ink">
              Illustrative preview
            </span>
          </div>

          <h1 className="text-[1.85rem] leading-[1.12] font-bold tracking-tight text-ink sm:text-4xl">
            {LANDING_COPY.headline}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
            {LANDING_COPY.subheadline}
          </p>

          <div className="pt-1">
            <Link
              href="/start"
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent px-6 text-base font-semibold text-white shadow-xs transition hover:bg-accent-hover sm:w-auto"
            >
              {LANDING_COPY.cta}
            </Link>
          </div>

          <p className="rounded-xl border border-line bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
            {LANDING_COPY.privacyLine}
          </p>
        </section>

        <section aria-labelledby="how-it-works" className="flex flex-col gap-3">
          <h2
            id="how-it-works"
            className="text-xs font-semibold tracking-wider text-ink-muted uppercase"
          >
            {LANDING_COPY.stepsHeading}
          </h2>
          <ol className="flex flex-col gap-3">
            {LANDING_COPY.steps.map((step) => (
              <li
                key={step.number}
                className="flex items-start gap-3.5 rounded-2xl border border-line bg-surface p-4 shadow-xs"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft font-mono text-xs font-bold text-accent">
                  {step.number}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="commitments"
          className="rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5"
        >
          <h2 id="commitments" className="text-sm font-semibold tracking-tight text-ink">
            {LANDING_COPY.commitmentsHeading}
          </h2>
          <ul className="mt-3 flex flex-col gap-2.5 text-xs leading-relaxed text-ink-muted">
            {LANDING_COPY.commitments.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
