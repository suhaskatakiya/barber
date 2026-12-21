"use client";

import { REGION_LIST, type RegionCode } from "@/config/regions";
import { FOOTER_COPY } from "@/content/copy";
import { formatRegionPrice, getRegionConfig } from "@/lib/region";
import { useAppStore } from "@/lib/store";

export function RegionSelector() {
  const { state, setRegion } = useAppStore();
  const activeRegion = getRegionConfig(state.region);
  const priceLabel = formatRegionPrice(activeRegion);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
        <span className="inline-flex items-center rounded-full border border-line bg-surface px-2.5 py-0.5 font-medium text-ink">
          {activeRegion.privacyLabel}
        </span>
        <span>
          {FOOTER_COPY.placeholderPricePrefix}: {priceLabel} ({activeRegion.currency})
        </span>
      </div>

      <div className="flex items-center gap-2">
        <label
          htmlFor="region-select"
          className="text-xs font-medium whitespace-nowrap text-ink-muted"
        >
          {FOOTER_COPY.regionLabel}
        </label>
        <select
          id="region-select"
          value={state.region}
          onChange={(event) => setRegion(event.target.value as RegionCode)}
          className="min-h-[38px] rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink shadow-xs transition hover:border-ink"
        >
          {REGION_LIST.map((region) => (
            <option key={region.code} value={region.code}>
              {region.label} ({region.currency})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

