"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BRAND_NAME } from "@/config/brand";
import { FLOW_STEPS, FOOTER_COPY } from "@/content/copy";
import { RegionSelector } from "./RegionSelector";

interface AppShellProps {
  children: ReactNode;
  maxWidth?: "narrow" | "wide";
}

export function AppShell({ children, maxWidth = "narrow" }: AppShellProps) {
  const pathname = usePathname();
  const activeStepIndex = FLOW_STEPS.findIndex((step) => step.path === pathname);
  const widthClass = maxWidth === "wide" ? "max-w-2xl" : "max-w-lg";

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <header className="no-print sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
        <div className={`mx-auto flex w-full ${widthClass} flex-col gap-2 px-4 py-3`}>
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-ink"
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-xs font-bold text-white"
              >
                B
              </span>
              <span>{BRAND_NAME}</span>
            </Link>

            {activeStepIndex >= 0 ? (
              <span className="text-xs font-medium text-ink-muted tabular-nums">
                Step {activeStepIndex + 1} of {FLOW_STEPS.length}
              </span>
            ) : (
              <span className="text-xs font-medium text-ink-muted">
                {FOOTER_COPY.adultsOnly}
              </span>
            )}
          </div>

          {activeStepIndex >= 0 && (
            <nav aria-label="Brief steps" className="grid grid-cols-5 gap-1.5">
              {FLOW_STEPS.map((step, index) => {
                const isDone = index < activeStepIndex;
                const isCurrent = index === activeStepIndex;
                return (
                  <div key={step.path} className="flex flex-col gap-1">
                    <span
                      aria-hidden="true"
                      className={`h-1 w-full rounded-full transition-colors ${
                        isCurrent
                          ? "bg-accent"
                          : isDone
                            ? "bg-accent/45"
                            : "bg-line-strong/60"
                      }`}
                    />
                    <span
                      aria-current={isCurrent ? "step" : undefined}
                      className={`truncate text-[10px] leading-tight ${
                        isCurrent ? "font-semibold text-ink" : "text-ink-muted"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      <main
        className={`mx-auto flex w-full flex-1 flex-col px-4 py-6 ${widthClass} print:max-w-none print:px-0 print:py-0`}
      >
        {children}
      </main>

      <footer className="no-print border-t border-line bg-surface/80">
        <div className={`mx-auto flex w-full ${widthClass} flex-col gap-3 px-4 py-4`}>
          <RegionSelector />
          <nav
            aria-label="Legal and consent links"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-2 text-xs font-medium text-ink"
          >
            <Link
              href="/privacy"
              className="inline-flex min-h-[44px] items-center underline underline-offset-2 transition hover:text-accent"
            >
              {FOOTER_COPY.privacyLink}
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-[44px] items-center underline underline-offset-2 transition hover:text-accent"
            >
              {FOOTER_COPY.termsLink}
            </Link>
            <Link
              href="/privacy#marketing-consent"
              className="inline-flex min-h-[44px] items-center underline underline-offset-2 transition hover:text-accent"
            >
              {FOOTER_COPY.marketingConsentLink}
            </Link>
          </nav>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
            <span>{FOOTER_COPY.memoryPrivacy}</span>
            <span>{FOOTER_COPY.adultsOnly}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
