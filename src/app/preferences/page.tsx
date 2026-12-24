"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ConsentGate } from "@/components/ConsentGate";
import { PREFERENCES_COPY } from "@/content/copy";
import {
  CHEEKLINE_OPTIONS,
  LENGTH_OPTIONS,
  NECKLINE_OPTIONS,
  SHAPE_OPTIONS,
  UPKEEP_OPTIONS,
  type TermOption,
} from "@/content/terminology";
import { isRegularAllowanceExhausted } from "@/lib/previewFlow";
import { useAppStore } from "@/lib/store";

function OptionGroup<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  columns = 1,
}: {
  name: string;
  legend: string;
  options: TermOption<T>[];
  value: T;
  onChange: (next: T) => void;
  columns?: 1 | 2;
}) {
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="text-sm font-semibold tracking-tight text-ink">{legend}</legend>
      <div
        className={`grid gap-2 ${
          columns === 2 ? "grid-cols-1 min-[360px]:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <label
              key={option.value}
              className={`flex min-h-[52px] cursor-pointer flex-col gap-0.5 rounded-2xl border p-3.5 transition ${
                isSelected
                  ? "border-accent bg-accent-soft/70 ring-1 ring-accent"
                  : "border-line bg-surface hover:border-line-strong"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <input
                  type="radio"
                  name={name}
                  value={option.value}
                  checked={isSelected}
                  onChange={() => onChange(option.value)}
                  className="h-4 w-4 shrink-0 accent-accent"
                />
                <span className="text-sm font-semibold text-ink">{option.label}</span>
              </span>
              <span className="pl-6 text-xs leading-snug text-ink-muted">
                {option.description}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function PreferencesPage() {
  const router = useRouter();
  const { state, setPreferences } = useAppStore();
  const { preferences } = state;

  const remaining = PREFERENCES_COPY.maxNotesChars - preferences.notes.length;
  const selectedLength =
    LENGTH_OPTIONS.find((item) => item.value === preferences.length)?.label ??
    preferences.length;
  const selectedShape =
    SHAPE_OPTIONS.find((item) => item.value === preferences.shape)?.label ??
    preferences.shape;
  const selectedUpkeep =
    UPKEEP_OPTIONS.find((item) => item.value === preferences.upkeep)?.label ??
    preferences.upkeep;
  const allowanceExhausted = isRegularAllowanceExhausted({
    provider: state.previewProvider,
    callsUsed: state.previewCallsUsed,
    retriesUsed: state.previewRetriesUsed,
    quotaExhausted: state.previewQuotaExhausted,
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push("/previews");
  }

  return (
    <ConsentGate>
      <AppShell>
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <header className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {PREFERENCES_COPY.heading}
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              {PREFERENCES_COPY.intro}
            </p>
            {allowanceExhausted && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-xl border border-warn-line bg-warn-soft px-3.5 py-2.5 text-xs leading-relaxed text-warn-ink"
              >
                {PREFERENCES_COPY.allowanceExhaustedNotice}
              </p>
            )}
          </header>

          <OptionGroup
            name="length"
            legend={PREFERENCES_COPY.lengthLabel}
            options={LENGTH_OPTIONS}
            value={preferences.length}
            onChange={(length) => setPreferences({ length })}
            columns={2}
          />

          <OptionGroup
            name="shape"
            legend={PREFERENCES_COPY.shapeLabel}
            options={SHAPE_OPTIONS}
            value={preferences.shape}
            onChange={(shape) => setPreferences({ shape })}
          />

          <OptionGroup
            name="upkeep"
            legend={PREFERENCES_COPY.upkeepLabel}
            options={UPKEEP_OPTIONS}
            value={preferences.upkeep}
            onChange={(upkeep) => setPreferences({ upkeep })}
          />

          <OptionGroup
            name="neckline"
            legend={PREFERENCES_COPY.necklineLabel}
            options={NECKLINE_OPTIONS}
            value={preferences.neckline}
            onChange={(neckline) => setPreferences({ neckline })}
          />

          <OptionGroup
            name="cheekline"
            legend={PREFERENCES_COPY.cheeklineLabel}
            options={CHEEKLINE_OPTIONS}
            value={preferences.cheekline}
            onChange={(cheekline) => setPreferences({ cheekline })}
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="barber-notes"
                className="text-sm font-semibold tracking-tight text-ink"
              >
                {PREFERENCES_COPY.notesLabel}
              </label>
              <span className="text-xs text-ink-muted tabular-nums" aria-live="polite">
                {preferences.notes.length}/{PREFERENCES_COPY.maxNotesChars}
              </span>
            </div>
            <textarea
              id="barber-notes"
              rows={4}
              maxLength={PREFERENCES_COPY.maxNotesChars}
              value={preferences.notes}
              onChange={(event) => setPreferences({ notes: event.target.value })}
              placeholder={PREFERENCES_COPY.notesPlaceholder}
              aria-describedby="barber-notes-hint"
              className="w-full rounded-2xl border border-line-strong bg-surface p-3.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted/70 focus:border-accent"
            />
            <p id="barber-notes-hint" className="text-xs text-ink-muted">
              {PREFERENCES_COPY.notesHint} ({remaining} characters left)
            </p>
          </div>

          <div
            aria-live="polite"
            className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-muted"
          >
            <span className="font-semibold text-ink">Current summary:</span>{" "}
            {selectedLength} · {selectedShape} · {selectedUpkeep}
          </div>

          <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
            <button
              type="submit"
              className="min-h-[48px] flex-1 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              {allowanceExhausted
                ? PREFERENCES_COPY.ctaAllowanceUsed
                : PREFERENCES_COPY.cta}
            </button>
            <Link
              href="/capture"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-line-strong bg-surface px-5 text-sm font-medium text-ink transition hover:bg-paper"
            >
              {PREFERENCES_COPY.back}
            </Link>
          </div>
        </form>
      </AppShell>
    </ConsentGate>
  );
}
