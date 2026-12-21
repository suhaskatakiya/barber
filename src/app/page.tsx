import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { LANDING_COPY } from "@/content/copy";

export default function LandingPage() {
  return (
    <AppShell>
      <div className="flex flex-col gap-8">
        <section className="flex flex-col gap-4 pt-2">
          <p className="text-xs font-semibold tracking-wider text-accent uppercase">
            {LANDING_COPY.eyebrow}
          </p>
          <h1 className="text-3xl leading-[1.12] font-bold tracking-tight text-ink sm:text-4xl">
            {LANDING_COPY.headline}
          </h1>
          <p className="text-base leading-relaxed text-ink-muted">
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

          <p className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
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
                className="flex items-start gap-3.5 rounded-2xl border border-line bg-surface p-4"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft font-mono text-xs font-bold text-accent">
                  {step.number}
                </span>
                <div>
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
          className="rounded-2xl border border-line bg-surface p-4"
        >
          <h2 id="commitments" className="text-sm font-semibold tracking-tight text-ink">
            {LANDING_COPY.commitmentsHeading}
          </h2>
          <ul className="mt-2.5 flex flex-col gap-2 text-xs text-ink-muted">
            {LANDING_COPY.commitments.map((item) => (
              <li key={item} className="flex items-start gap-2">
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
