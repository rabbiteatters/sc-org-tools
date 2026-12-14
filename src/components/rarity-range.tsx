"use client";

import { useRangeSlider } from "./use-range-slider";

export type RangeStop = { key: string; label: string; count: number };

type RarityRangeProps = {
  stops: RangeStop[];
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  label?: string;
};

/** Vertical range slider with two draggable handles snapping to labelled stops. */
export function RarityRange({ stops, low, high, onChange, label = "Rarity range" }: RarityRangeProps) {
  const { trackRef, handleProps, pick, percent } = useRangeSlider({
    count: stops.length,
    low,
    high,
    onChange,
    axis: "y",
  });

  return (
    <div className="rarity-range" role="group" aria-label={label}>
      <div className="rarity-range-track" ref={trackRef}>
        <span className="rarity-range-rail" aria-hidden="true" />
        <span
          className="rarity-range-fill"
          aria-hidden="true"
          style={{ top: `${percent(low)}%`, height: `${percent(high) - percent(low)}%` }}
        />
        {(["low", "high"] as const).map((handle) => {
          const index = handle === "low" ? low : high;
          return (
            <div
              key={handle}
              role="slider"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label={handle === "low" ? `${label} minimum` : `${label} maximum`}
              aria-valuemin={0}
              aria-valuemax={stops.length - 1}
              aria-valuenow={index}
              aria-valuetext={stops[index]?.label}
              data-handle={handle}
              className="rarity-range-handle"
              style={{ top: `${percent(index)}%` }}
              {...handleProps(handle)}
            />
          );
        })}
      </div>
      <ul className="rarity-range-stops">
        {stops.map((stop, index) => (
          <li key={stop.key}>
            <button
              type="button"
              tabIndex={-1}
              data-in-range={index >= low && index <= high}
              className={`rarity-range-stop rarity-btn rarity-btn-${stop.key}`}
              onClick={() => pick(index)}
            >
              <span className={`rarity-badge rarity-badge-${stop.key}`}>{stop.label}</span>
              <span className="category-count">{stop.count}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
