import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { MarketingConsentControl } from "@/components/MarketingConsentControl";
import { PrivacyModeNotice } from "@/components/PrivacyModeNotice";
import { GOOGLE_POLICY_LINKS } from "@/config/legal";
import { PRIVACY_PAGE_COPY } from "@/content/legal";

export default function PrivacyPage() {
  return (
    <AppShell maxWidth="wide">
      <article className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="text-xs font-semibold tracking-wider text-accent uppercase">
            {PRIVACY_PAGE_COPY.eyebrow}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {PRIVACY_PAGE_COPY.title}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {PRIVACY_PAGE_COPY.intro}
          </p>
        </header>

        <PrivacyModeNotice />

        <section
          aria-labelledby="privacy-placeholders-heading"
          className="rounded-2xl border border-warn-line bg-warn-soft p-4"
        >
          <h2
            id="privacy-placeholders-heading"
            className="text-sm font-semibold text-warn-ink"
          >
            {PRIVACY_PAGE_COPY.placeholdersHeading}
          </h2>
          <dl className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PRIVACY_PAGE_COPY.placeholders.map((item) => (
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

        <section
          aria-labelledby="photo-flow-heading"
          className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5"
        >
          <h2
            id="photo-flow-heading"
            className="text-lg font-semibold tracking-tight text-ink"
          >
            {PRIVACY_PAGE_COPY.photoFlowHeading}
          </h2>
          <ol className="flex flex-col gap-3">
            {PRIVACY_PAGE_COPY.photoFlowSteps.map((step) => (
              <li key={step.title} className="rounded-xl border border-line bg-paper p-3">
                <h3 className="text-sm font-semibold text-ink">{step.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="mode-comparison-heading"
          className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5"
        >
          <h2
            id="mode-comparison-heading"
            className="text-lg font-semibold tracking-tight text-ink"
          >
            {PRIVACY_PAGE_COPY.modeComparisonHeading}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line text-ink-muted">
                  <th className="py-2 pr-3 font-semibold">Aspect</th>
                  <th className="py-2 pr-3 font-semibold">Mock mode</th>
                  <th className="py-2 font-semibold">Live Gemini mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {PRIVACY_PAGE_COPY.modeComparisonRows.map((row) => (
                  <tr key={row.aspect}>
                    <th className="py-2.5 pr-3 font-medium text-ink">{row.aspect}</th>
                    <td className="py-2.5 pr-3 text-ink-muted">{row.mock}</td>
                    <td className="py-2.5 text-ink">{row.live}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-labelledby="third-party-heading"
          className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5"
        >
          <h2
            id="third-party-heading"
            className="text-lg font-semibold tracking-tight text-ink"
          >
            {PRIVACY_PAGE_COPY.thirdPartyHeading}
          </h2>
          <ul className="flex flex-col gap-2 text-xs leading-relaxed text-ink-muted">
            {PRIVACY_PAGE_COPY.thirdPartyBullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>

          <div className="mt-2 border-t border-line pt-3">
            <h3 className="text-sm font-semibold text-ink">
              {PRIVACY_PAGE_COPY.googleLinksHeading}
            </h3>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {PRIVACY_PAGE_COPY.googleLinksNote}
            </p>
            <ul className="mt-2.5 flex flex-col gap-2">
              {GOOGLE_POLICY_LINKS.map((link) => (
                <li
                  key={link.url}
                  className="rounded-xl border border-line bg-paper px-3 py-2"
                >
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-accent underline underline-offset-2 hover:text-accent-hover"
                  >
                    {link.label}
                  </a>
                  <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                    {link.description}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <MarketingConsentControl />

        <section
          aria-labelledby="regional-privacy-heading"
          className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5"
        >
          <h2
            id="regional-privacy-heading"
            className="text-lg font-semibold tracking-tight text-ink"
          >
            {PRIVACY_PAGE_COPY.regionalHeading}
          </h2>
          <p className="text-xs leading-relaxed text-warn-ink">
            {PRIVACY_PAGE_COPY.regionalNote}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PRIVACY_PAGE_COPY.regionalSections.map((region) => (
              <div
                key={region.id}
                id={`region-${region.id}`}
                className="rounded-xl border border-line bg-paper p-3.5"
              >
                <h3 className="text-sm font-semibold text-ink">{region.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  {region.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            href="/terms"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition hover:bg-paper"
          >
            {PRIVACY_PAGE_COPY.termsLinkLabel}
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition hover:bg-paper"
          >
            {PRIVACY_PAGE_COPY.backHomeLabel}
          </Link>
        </div>
      </article>
    </AppShell>
  );
}
