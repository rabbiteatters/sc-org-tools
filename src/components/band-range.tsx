"use client";

import { useEffect, useRef, useState } from "react";

import { QUALITY_BANDS, bandLabel, bandTone, formatBandRange } from "@/lib/ore-quality-types";
import { useRangeSlider } from "./use-range-slider";

type BandRangeProps = {
  /** Lot count per band, index 0 = B1. */
  counts: number[];
  /** Zero-based band indexes (0 = B1). */
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  /** Text shown on the trigger instead of the range (e.g. while another filter overrides it). */
  summaryOverride?: string;
  /** False while another filter (legacy lots) overrides the range. */
  active?: boolean;
  label?: string;
};

const LAST = QUALITY_BANDS.length - 1;

/**
 * Quality band filter in the rarity dropdown style, laid out horizontally: a
 * chip opens a menu with the B1-B8 tags over a track. Drag either end dot to
 * set the range (or use arrow keys), click a tag for just that band, and All
 * clears the filter. The full range counts as no filter.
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
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { trackRef, handleProps, percent } = useRangeSlider({
    count: QUALITY_BANDS.length,
    low,
    high,
    onChange,
    axis: "x",
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const full = low === 0 && high === LAST;
  const filtered = !full && active;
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
    <div className="category-dd band-dd" ref={rootRef} data-open={open || undefined}>
      <button
        type="button"
        className="category-chip"
        data-testid="band-filter"
        aria-pressed={filtered || summaryOverride != null}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="band-dd-label">Quality</span>
        <span className="band-dd-value" data-testid="band-filter-value">
          {summary}
        </span>
        <span className="category-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open ? (
        <div className="category-menu band-filter-menu" role="group" aria-label={label}>
          <div className="band-filter-head">
            <span className="band-filter-hint">Drag the dots or click a band</span>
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
              style={{ left: `${percent(low)}%`, width: `${percent(high) - percent(low)}%` }}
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
                  <span className="band-badge band-filter-tag">{bandLabel(entry.band)}</span>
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
                  aria-label={handle === "low" ? `${label} minimum` : `${label} maximum`}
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
      ) : null}
    </div>
  );
}
