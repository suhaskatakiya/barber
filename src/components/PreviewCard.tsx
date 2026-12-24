"use client";

import { PREVIEWS_COPY } from "@/content/copy";
import type { BeardShape } from "@/content/terminology";
import type { PreviewOption } from "@/lib/types";

interface PreviewCardProps {
  option: PreviewOption;
  selected: boolean;
  onSelect: () => void;
}

function getBeardGuidePath(shape: BeardShape): string {
  switch (shape) {
    case "boxed":
      return "M 84 218 L 90 278 Q 150 294 210 278 L 216 218";
    case "rounded":
      return "M 84 218 Q 150 304 216 218";
    case "full-natural":
    default:
      return "M 82 212 Q 112 292 150 306 Q 188 292 218 212";
  }
}

export function BeardPreviewVisual({
  option,
  compact = false,
}: {
  option: PreviewOption;
  compact?: boolean;
}) {
  const guidePath = getBeardGuidePath(option.guideOverlay.shape);

  const isRemote = option.source === "remote";

  return (
    <div
      className={`grid grid-cols-2 gap-2 ${
        compact ? "print:mx-auto print:max-w-[360px] print:gap-3" : ""
      }`}
    >
      {[
        { src: option.frontImageUrl, label: "Front", isSide: false },
        {
          src: option.sideImageUrl,
          label: isRemote ? "45° side (ref)" : "45° side",
          isSide: true,
        },
      ].map((frame) => (
        <figure
          key={frame.label}
          className="relative aspect-[3/4] overflow-hidden rounded-xl border border-line bg-paper"
        >
          <img
            src={frame.src}
            alt={`${option.title} — ${frame.label} (${option.illustrativeLabel})`}
            className="h-full w-full object-cover"
          />
          {/* Non-destructive beard-only outline guide for mock previews; skipped for edited remote images. */}
          {!isRemote && (
            <svg
              aria-hidden="true"
              viewBox="0 0 300 400"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <g transform={frame.isSide ? "translate(14 0)" : undefined}>
                <path
                  d={guidePath}
                  fill="none"
                  stroke="#1b4332"
                  strokeOpacity="0.9"
                  strokeWidth="4"
                  strokeDasharray={option.variant === "softer" ? "8 6" : "0"}
                  strokeLinecap="round"
                />
                <path
                  d={guidePath}
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.85"
                  strokeWidth="1.5"
                  strokeDasharray={option.variant === "softer" ? "8 6" : "0"}
                  strokeLinecap="round"
                />
              </g>
            </svg>
          )}
          <span
            className={`print-preserve-bg absolute top-1.5 left-1.5 rounded-full bg-ink/85 px-2 py-0.5 font-semibold tracking-wide text-white uppercase ${
              compact ? "text-[9px]" : "text-[10px]"
            }`}
          >
            {option.illustrativeLabel}
          </span>
          <figcaption className="print-preserve-bg absolute right-1.5 bottom-1.5 rounded bg-surface/90 px-1.5 py-0.5 text-[10px] font-medium text-ink">
            {frame.label}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function PreviewCard({ option, selected, onSelect }: PreviewCardProps) {
  return (
    <article
      className={`flex flex-col gap-3 rounded-2xl border p-4 transition ${
        selected
          ? "border-accent bg-surface ring-2 ring-accent/20"
          : "border-line bg-surface hover:border-line-strong"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-full border border-warn-line bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn-ink">
              {PREVIEWS_COPY.illustrativeBadge}
            </span>
            <span className="inline-flex items-center rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              {option.variant === "primary" ? "Matches your picks" : "Softer grow-out"}
            </span>
          </div>
          <h2 className="mt-2 text-base font-semibold tracking-tight text-ink">
            {option.title}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
            {option.summary}
          </p>
        </div>

        {selected && (
          <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-white">
            {PREVIEWS_COPY.selectedBadge}
          </span>
        )}
      </div>

      <BeardPreviewVisual option={option} />

      <div className="rounded-xl border border-line bg-paper p-3">
        <p className="text-[11px] font-semibold tracking-wide text-ink uppercase">
          {PREVIEWS_COPY.feasibilityHeading}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          {option.feasibilityNote}
        </p>
      </div>

      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={`min-h-[44px] w-full rounded-xl px-4 text-sm font-semibold transition ${
          selected
            ? "bg-accent text-white"
            : "border border-ink bg-surface text-ink hover:bg-paper"
        }`}
      >
        {selected ? PREVIEWS_COPY.selectedBadge : PREVIEWS_COPY.selectButton}
      </button>
    </article>
  );
}
