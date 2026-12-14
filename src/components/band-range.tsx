"use client";

import { QUALITY_BANDS, bandLabel, bandTone, formatBandRange } from "@/lib/ore-quality-types";
import { useRangeSlider } from "./use-range-slider";

type BandRangeProps = {
  /** Lot count per band, index 0 = B1. */
  counts: number[];
  /** Zero-based band indexes (0 = B1). */
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  /** False while another filter (legacy lots) overrides the range. */
  active?: boolean;
  label?: string;
};

/**
 * The B1-B8 band bar as a range filter: two draggable handles snap to band
 * stops under the chips; clicking a chip selects just that band.
 */
export function BandRange({
  counts,
  low,
  high,
  onChange,
  active = true,
  label = "Quality band range",
}: BandRangeProps) {
  const last = QUALITY_BANDS.length - 1;
  const { trackRef, handleProps, percent } = useRangeSlider({
    count: QUALITY_BANDS.length,
    low,
    high,
    onChange,
    axis: "x",
  });

  const valueText = (index: number) =>
    `${bandLabel(index + 1)}, quality ${formatBandRange(QUALITY_BANDS[index])}`;

  return (
    <div className="band-range" role="group" aria-label={label}>
      <ul className="band-range-chips">
        {QUALITY_BANDS.map((entry, index) => (
          <li key={entry.band}>
            <button
              type="button"
              tabIndex={-1}
              data-band={entry.band}
              data-in-range={active && index >= low && index <= high}
              className={`band-range-chip ${bandTone(entry.band)}`}
              title={`Only ${bandLabel(entry.band)}: lots at quality ${formatBandRange(entry)}`}
              onClick={() => onChange(index, index)}
            >
              <span className="band-chip-label">{bandLabel(entry.band)}</span>
              <span className="band-range-count">{counts[index] ?? 0}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="band-range-track" ref={trackRef} data-active={active}>
        <span className="band-range-rail" aria-hidden="true" />
        <span
          className="band-range-fill"
          aria-hidden="true"
          style={{
            clipPath: `inset(0 ${100 - (high / last) * 100}% 0 ${(low / last) * 100}%)`,
          }}
        />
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
              aria-valuemax={last}
              aria-valuenow={index}
              aria-valuetext={valueText(index)}
              data-handle={handle}
              className={`band-range-handle ${bandTone(index + 1)}`}
              style={{ left: `${percent(index)}%` }}
              {...handleProps(handle)}
            />
          );
        })}
      </div>
    </div>
  );
}
