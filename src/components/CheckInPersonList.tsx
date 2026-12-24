import { CHECK_IN_PERSON_ITEMS } from "@/content/terminology";

interface CheckInPersonListProps {
  heading: string;
  items?: string[];
  compact?: boolean;
}

export function CheckInPersonList({
  heading,
  items = CHECK_IN_PERSON_ITEMS,
  compact = false,
}: CheckInPersonListProps) {
  return (
    <section
      aria-label={heading}
      className={`print-avoid-break rounded-2xl border border-line bg-surface ${
        compact ? "p-3.5" : "p-4"
      }`}
    >
      <h2 className="text-sm font-semibold tracking-tight text-ink">{heading}</h2>
      <ul
        className={`mt-2.5 flex flex-col ${
          compact ? "gap-1.5 text-xs" : "gap-2 text-sm"
        } text-ink-muted`}
      >
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2.5 leading-snug">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border border-line-strong bg-paper print:border-ink"
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
