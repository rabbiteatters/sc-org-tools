"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";

export type RangeHandle = "low" | "high";

type RangeSliderOptions = {
  count: number;
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  axis: "x" | "y";
};

type HandleProps = {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

/**
 * Two-handle range over `count` equally sized stops. Handles snap to stops,
 * never cross, and when stacked either one can be pulled both ways. Shared by
 * the vertical rarity slider and the horizontal band bar.
 */
export function useRangeSlider({ count, low, high, onChange, axis }: RangeSliderOptions): {
  trackRef: RefObject<HTMLDivElement | null>;
  handleProps: (handle: RangeHandle) => HandleProps;
  pick: (index: number) => void;
  percent: (index: number) => number;
} {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ anchor: number; free: boolean } | null>(null);
  const last = count - 1;
  const clamp = (value: number) => Math.max(0, Math.min(last, value));

  const indexAt = (event: PointerEvent<HTMLElement>) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const size = axis === "x" ? rect.width : rect.height;
    if (size === 0) return 0;
    const offset = axis === "x" ? event.clientX - rect.left : event.clientY - rect.top;
    return clamp(Math.floor((offset / size) * count));
  };

  const move = (handle: RangeHandle, index: number) => {
    if (handle === "low") onChange(Math.min(index, high), high);
    else onChange(low, Math.max(index, low));
  };

  const handleProps = (handle: RangeHandle): HandleProps => ({
    onPointerDown: (event) => {
      event.preventDefault();
      dragRef.current = { anchor: handle === "low" ? high : low, free: low === high };
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.focus();
    },
    onPointerMove: (event) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const index = indexAt(event);
      const state = dragRef.current;
      if (state?.free) onChange(Math.min(index, state.anchor), Math.max(index, state.anchor));
      else move(handle, index);
    },
    onPointerUp: (event) => {
      dragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    },
    onPointerCancel: (event) => {
      dragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    },
    onKeyDown: (event) => {
      const decrease = axis === "x" ? ["ArrowLeft", "ArrowDown"] : ["ArrowUp", "ArrowLeft"];
      const increase = axis === "x" ? ["ArrowRight", "ArrowUp"] : ["ArrowDown", "ArrowRight"];
      const step = decrease.includes(event.key)
        ? -1
        : increase.includes(event.key)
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
      move(handle, clamp((handle === "low" ? low : high) + step));
    },
  });

  const pick = (index: number) => {
    if (index < low) onChange(index, high);
    else if (index > high) onChange(low, index);
    else if (index - low <= high - index) onChange(index, high);
    else onChange(low, index);
  };

  const percent = (index: number) => ((index + 0.5) / count) * 100;

  return { trackRef, handleProps, pick, percent };
}
