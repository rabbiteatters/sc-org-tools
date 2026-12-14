"use client";

import { useEffect, useId, useRef, useState } from "react";

export type MultiSelectOption = { value: string; label: string };

/**
 * Dropdown of checkboxes. An empty selection means "no filter" (everything shows) and
 * is drawn with every option ticked; ticking an option from there keeps only that one.
 */
export function MultiSelectFilter({
  label,
  options,
  selected,
  onChange,
  testId,
  allLabel = "All",
}: {
  label: string;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  testId: string;
  allLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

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

  const labels = options.filter((option) => selected.includes(option.value)).map((option) => option.label);
  const summary =
    labels.length === 0 ? allLabel : labels.length === 1 ? labels[0] : `${labels.length} selected`;

  function toggle(value: string) {
    if (selected.length === 0) {
      onChange([value]);
      return;
    }
    const next = selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value];
    onChange(next.length === options.length ? [] : next);
  }

  return (
    <div className="category-dd multi-dd" ref={rootRef} data-open={open || undefined}>
      <button
        type="button"
        className="category-chip"
        data-testid={testId}
        aria-pressed={selected.length > 0}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="multi-dd-label">{label}</span>
        <span className="multi-dd-value" data-testid={`${testId}-value`}>
          {summary}
        </span>
        <span className="category-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open ? (
        <div className="category-menu" id={menuId} role="group" aria-label={label}>
          <label className="category-option category-option-all">
            <input type="checkbox" checked={selected.length === 0} onChange={() => onChange([])} />
            <span>{allLabel}</span>
          </label>
          {options.map((option) => (
            <label className="category-option" key={option.value}>
              <input
                type="checkbox"
                checked={selected.length === 0 || selected.includes(option.value)}
                onChange={() => toggle(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}
