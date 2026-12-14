"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { rarityLabel, type MaterialRarity } from "@/lib/material-rarity";

const STEPS: MaterialRarity[] = ["common", "uncommon", "rare", "epic", "legendary"];

type Range = { lo: number; hi: number };

function toRange(selected: string[]): Range | null {
  const indexes = STEPS.map((rarity, index) => (selected.includes(rarity) ? index : -1)).filter(
    (index) => index >= 0,
  );
  return indexes.length ? { lo: Math.min(...indexes), hi: Math.max(...indexes) } : null;
}

function fromRange(range: Range | null): string[] {
  if (!range || (range.lo === 0 && range.hi === STEPS.length - 1)) return [];
  return STEPS.slice(range.lo, range.hi + 1);
}

/**
 * Point-to-point rarity selector: drag across the tags to pick a range, or click
 * one tag to pick only it. Dragging moves whichever end of the range is closer to
 * the pointer and keeps the other end fixed. "All" counts as the full range, so
 * dragging from Legendary moves the bottom end and leaves the top end alone.
 * An empty selection means "no filter".
 */
export function RarityRangeFilter({
  selected,
  onChange,
  testId,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  testId: string;
}) {
  const range = toRange(selected);
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ anchor: number; start: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function positionAt(clientY: number): number {
    const box = trackRef.current?.getBoundingClientRect();
    if (!box || box.height === 0) return 0;
    return Math.min(STEPS.length, Math.max(0, ((clientY - box.top) / box.height) * STEPS.length));
  }

  function indexAt(clientY: number): number {
    return Math.min(STEPS.length - 1, Math.floor(positionAt(clientY)));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const position = positionAt(event.clientY);
    const start = Math.min(STEPS.length - 1, Math.floor(position));
    const current = range ?? { lo: 0, hi: STEPS.length - 1 };
    const closerToLow =
      Math.abs(position - (current.lo + 0.5)) < Math.abs(position - (current.hi + 0.5));
    const anchor = closerToLow ? current.hi : current.lo;
    drag.current = { anchor, start, moved: false };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    const index = indexAt(event.clientY);
    if (!state.moved && index === state.start) return;
    state.moved = true;
    const next = { lo: Math.min(state.anchor, index), hi: Math.max(state.anchor, index) };
    if (!range || range.lo !== next.lo || range.hi !== next.hi) onChange(fromRange(next));
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!state || state.moved) return;
    const only = range && range.lo === state.start && range.hi === state.start;
    onChange(only ? [] : fromRange({ lo: state.start, hi: state.start }));
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (event.shiftKey && range) {
        onChange(fromRange({ lo: Math.min(range.lo, index), hi: Math.max(range.hi, index) }));
      } else {
        const only = range && range.lo === index && range.hi === index;
        onChange(only ? [] : fromRange({ lo: index, hi: index }));
      }
    } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      const next = index + (event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1);
      trackRef.current?.querySelectorAll<HTMLButtonElement>("[data-step]")[next]?.focus();
    }
  }

  const summary = !range
    ? "All"
    : range.lo === range.hi
      ? rarityLabel(STEPS[range.lo])
      : `${rarityLabel(STEPS[range.lo])} to ${rarityLabel(STEPS[range.hi])}`;

  const view = range ?? { lo: 0, hi: STEPS.length - 1 };

  return (
    <div className="category-dd multi-dd" ref={rootRef} data-open={open || undefined}>
      <button
        type="button"
        className="category-chip"
        data-testid={testId}
        aria-pressed={!!range}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="multi-dd-label">Rarity</span>
        <span className="multi-dd-value" data-testid={`${testId}-value`}>
          {summary}
        </span>
        <span className="category-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open ? (
        <div
          className="category-menu rarity-filter-menu"
          role="group"
          aria-label="Rarity range"
          data-dragging={dragging || undefined}
        >
          <div className="rarity-filter-head">
            <span className="rarity-filter-hint">Drag or click a rarity</span>
            <button
              type="button"
              className="rarity-filter-all"
              aria-pressed={!range}
              data-testid={`${testId}-all`}
              onClick={() => onChange([])}
            >
              All
            </button>
          </div>
          <div
            className="rarity-filter-track"
            ref={trackRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <span className="rarity-filter-rail" aria-hidden="true" />
            <span
              className="rarity-filter-fill"
              aria-hidden="true"
              style={{
                top: `${((view.lo + 0.5) / STEPS.length) * 100}%`,
                height: `${((view.hi - view.lo) / STEPS.length) * 100}%`,
              }}
            />
            {STEPS.map((rarity, index) => {
              const inRange = index >= view.lo && index <= view.hi;
              const end = !!range && (index === range.lo || index === range.hi);
              return (
                <button
                  key={rarity}
                  type="button"
                  data-step={index}
                  data-testid={`${testId}-${rarity}`}
                  data-end={end || undefined}
                  aria-pressed={inRange}
                  className={`rarity-filter-stop${inRange ? " active" : ""}`}
                  onKeyDown={(event) => onKeyDown(event, index)}
                >
                  <span className="rarity-filter-dot" aria-hidden="true" />
                  <span className={`rarity-badge rarity-filter-tag rarity-badge-${rarity}`}>
                    {rarityLabel(rarity)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}