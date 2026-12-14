"use client";

import {
  SORT_OPTIONS,
  sortDirLabel,
  type MaterialSort,
  type SortDir,
  type SortKey,
} from "@/lib/material-sort";

/** Name / Rarity segmented control plus the ascending/descending toggle. */
export function MaterialSortControls({
  sort,
  onChange,
  label,
  dirTestId,
}: {
  sort: MaterialSort;
  onChange: (sort: MaterialSort) => void;
  label: string;
  dirTestId: string;
}) {
  const dirText = sortDirLabel(sort.key, sort.dir);
  return (
    <div className="stock-seg stock-seg-sort" role="group" aria-label={label}>
      {SORT_OPTIONS.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={sort.key === option.key}
          className={sort.key === option.key ? "stock-seg-btn active" : "stock-seg-btn"}
          onClick={() => onChange({ key: option.key as SortKey, dir: sort.dir })}
        >
          {option.label}
        </button>
      ))}
      <button
        type="button"
        className="stock-seg-btn stock-seg-dir"
        data-testid={dirTestId}
        aria-label={`Order: ${dirText}. Click to reverse.`}
        title={dirText}
        onClick={() =>
          onChange({ key: sort.key, dir: (sort.dir === "asc" ? "desc" : "asc") as SortDir })
        }
      >
        <span aria-hidden="true">{sort.dir === "asc" ? "▲" : "▼"}</span>
      </button>
    </div>
  );
}
