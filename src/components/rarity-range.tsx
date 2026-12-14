"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";

export type RangeStop = { key: string; label: string; count: number };

type RarityRangeProps = {
  stops: RangeStop[];
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  label?: string;
};

type Handle = "low" | "high";

/** Vertical range slider with two draggable handles snapping to labelled stops. */
export function RarityRange({ stops, low, high, onChange, label = "Rarity range" }: RarityRangeProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ handle: Handle; anchor: number; free: boolean } | null>(null);
  const last = stops.length - 1;
  const clamp = (value: number) => Math.max(0, Math.min(last, value));

  const indexAt = (clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.height === 0) return 0;
    return clamp(Math.floor(((clientY - rect.top) / rect.height) * stops.length));
  };

  const move = (handle: Handle, index: number) => {
    if (handle === "low") onChange(Math.min(index, high), high);
    else onChange(low, Math.max(index, low));
  };

  const startDrag = (handle: Handle) => (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    // Stacked handles can be pulled either way; the other one stays put.
    dragRef.current = { handle, anchor: handle === "low" ? high : low, free: low === high };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
  };

  const drag = (handle: Handle) => (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const index = indexAt(event.clientY);
    const state = dragRef.current;
    if (state?.free) onChange(Math.min(index, state.anchor), Math.max(index, state.anchor));
    else move(handle, index);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onKey = (handle: Handle) => (event: KeyboardEvent<HTMLDivElement>) => {
    const current = handle === "low" ? low : high;
    const step =
      event.key === "ArrowUp" || event.key === "ArrowLeft"
        ? -1
        : event.key === "ArrowDown" || event.key === "ArrowRight"
          ? 1
          : event.key === "Home"
            ? -last
            : event.key === "End"
              ? last
              : 0;
    if (step === 0) return;
    event.preventDefault();
    if (low === high) {
      if (step < 0) onChange(clamp(low + step), high);
      else onChange(low, clamp(high + step));
      return;
    }
    move(handle, clamp(current + step));
  };

  const pickRow = (index: number) => {
    if (index < low) onChange(index, high);
    else if (index > high) onChange(low, index);
    else if (index - low <= high - index) onChange(index, high);
    else onChange(low, index);
  };

  const percent = (index: number) => ((index + 0.5) / stops.length) * 100;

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
              aria-valuemax={last}
              aria-valuenow={index}
              aria-valuetext={stops[index]?.label}
              data-handle={handle}
              className="rarity-range-handle"
              style={{ top: `${percent(index)}%` }}
              onPointerDown={startDrag(handle)}
              onPointerMove={drag(handle)}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={onKey(handle)}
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
              onClick={() => pickRow(index)}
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
