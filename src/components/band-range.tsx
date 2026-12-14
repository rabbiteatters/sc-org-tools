"use client";

import {
  QUALITY_BANDS,
  bandLabel,
  bandTone,
  formatBandRange,
} from "@/lib/ore-quality-types";
import { useRangeSlider } from "./use-range-slider";

type BandRangeProps = {
  /** Lot count per band, index 0 = B1. */
  counts: number[];
  /** Zero-based band indexes (0 = B1). */
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  /** Summary text shown instead of the range (e.g. while another filter overrides it). */
  summaryOverride?: string;
  /** False while another filter (legacy lots) overrides the range. */
  active?: boolean;
  label?: string;
};

const LAST = QUALITY_BANDS.length - 1;

/**
 * Inline quality band filter in the rarity filter style, laid out
 * horizontally: B1-B8 tags over a track. Drag either end dot to set the range
 * (or use arrow keys), click a tag for just that band, and All clears the
 * filter. The full range counts as no filter.
 */
export function BandRange({
  counts,
  low,
  high,
  onChange,
  summaryOverride,
  active = true,
  label = "Quality band range",
}: BandRangeProps) {
  const { trackRef, handleProps, percent } = useRangeSlider({
    count: QUALITY_BANDS.length,
    low,
    high,
    onChange,
    axis: "x",
  });

  const full = low === 0 && high === LAST;
  const summary =
    summaryOverride ??
    (full
      ? "All"
      : low === high
        ? bandLabel(low + 1)
        : `${bandLabel(low + 1)} to ${bandLabel(high + 1)}`);
  const valueText = (index: number) =>
    `${bandLabel(index + 1)}, quality ${formatBandRange(QUALITY_BANDS[index])}`;

  const pickBand = (index: number) => {
    const only = active && low === index && high === index;
    onChange(only ? 0 : index, only ? LAST : index);
  };

  return (
    <div className="band-filter" role="group" aria-label={label}>
      <div className="band-filter-head">
        <span className="band-filter-title">
          <span className="band-dd-label">Quality</span>
          <span className="band-dd-value" data-testid="band-filter-value">
            {summary}
          </span>
        </span>
        <button
          type="button"
          className="band-filter-all"
          aria-pressed={full && active}
          data-testid="band-all"
          onClick={() => onChange(0, LAST)}
        >
          All
        </button>
      </div>
      <div className="band-filter-track" ref={trackRef} data-active={active}>
        <span className="band-filter-rail" aria-hidden="true" />
        <span
          className="band-filter-fill"
          aria-hidden="true"
          style={{
            left: `${percent(low)}%`,
            width: `${percent(high) - percent(low)}%`,
          }}
        />
        {QUALITY_BANDS.map((entry, index) => {
          const inRange = active && index >= low && index <= high;
          return (
            <button
              key={entry.band}
              type="button"
              tabIndex={-1}
              data-band={entry.band}
              aria-pressed={inRange}
              className={`band-filter-stop ${bandTone(entry.band)}${inRange ? " active" : ""}`}
              title={`Only ${bandLabel(entry.band)}: lots at quality ${formatBandRange(entry)}`}
              onClick={() => pickBand(index)}
            >
              <span
                className={`band-chip band-filter-tag${inRange ? " active" : ""}`}
              >
                <span className="band-chip-label">{bandLabel(entry.band)}</span>
                <span
                  className="band-chip-value band-filter-range"
                  aria-label={formatBandRange(entry)}
                >
                  <span>{entry.min}</span>
                  <span>–{entry.max}</span>
                </span>
              </span>
              <span className="band-filter-dot" aria-hidden="true" />
              <span className="band-filter-count">{counts[index] ?? 0}</span>
            </button>
          );
        })}
        {(["low", "high"] as const).map((handle) => {
          const index = handle === "low" ? low : high;
          return (
            <div
              key={handle}
              role="slider"
              tabIndex={0}
              aria-orientation="horizontal"
              aria-label={
                handle === "low" ? `${label} minimum` : `${label} maximum`
              }
              aria-valuemin={0}
              aria-valuemax={LAST}
              aria-valuenow={index}
              aria-valuetext={valueText(index)}
              data-handle={handle}
              className="band-filter-handle"
              style={{ left: `${percent(index)}%` }}
              {...handleProps(handle)}
            />
          );
        })}
      </div>
    </div>
  );
}
