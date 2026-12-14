"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  formFilterLabel,
  formLabel,
  groupByMaterial,
  FORM_ORDER,
  type MaterialForm,
  type MaterialGroup,
} from "@/lib/material-form";
import {
  rarityLabel,
  RARITY_ORDER,
  type MaterialRarity,
} from "@/lib/material-rarity";
import type { MinableMaterial, MinablesPayload } from "@/lib/minable-types";

type MaterialSelectorProps = {
  name?: string;
  value: string;
  onChange: (name: string, material?: MinableMaterial) => void;
  materials: MinableMaterial[];
  required?: boolean;
  placeholder?: string;
  id?: string;
  allowCustom?: boolean;
  disabled?: boolean;
  /** Hide the state and rarity filters until the menu is open (several selectors on one form). */
  compact?: boolean;
};

type StateFilter = "all" | MaterialForm;
type RarityFilter = "all" | MaterialRarity;

type Entry = MaterialGroup<MinableMaterial> & {
  rarity: MaterialRarity;
  category: string;
  code: string | null;
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function variantsOf(group: Entry): MinableMaterial[] {
  return FORM_ORDER.map((form) => group[form]).filter(
    (material): material is MinableMaterial => material != null,
  );
}

/** Refined unless the filter (or availability) says otherwise. */
function defaultVariant(group: Entry, state: StateFilter): MinableMaterial {
  if (state !== "all" && group[state]) return group[state] as MinableMaterial;
  return (group.refined ?? group.raw) as MinableMaterial;
}

export function MaterialSelector({
  name = "materialName",
  value,
  onChange,
  materials,
  required = false,
  placeholder = "Search materials…",
  id,
  allowCustom = true,
  disabled = false,
  compact = false,
}: MaterialSelectorProps) {
  const listboxId = useId();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [highlight, setHighlight] = useState(0);
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>("all");

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery(value);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [value]);

  const entries = useMemo<Entry[]>(
    () =>
      groupByMaterial(
        materials,
        (material) => material.name,
        (material) => (material.form === "raw" ? "raw" : "refined"),
      )
        .map((group) => {
          const first = (group.refined ?? group.raw) as MinableMaterial;
          return {
            ...group,
            rarity: first.rarity,
            category: first.category,
            code: first.code,
          };
        })
        .sort((a, b) => {
          const rarity =
            RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity);
          if (rarity !== 0) return rarity;
          const category = a.category.localeCompare(b.category);
          if (category !== 0) return category;
          return a.name.localeCompare(b.name);
        }),
    [materials],
  );

  const stateCounts = useMemo(() => {
    const counts = { raw: 0, refined: 0 };
    for (const entry of entries) {
      if (entry.raw) counts.raw += 1;
      if (entry.refined) counts.refined += 1;
    }
    return counts;
  }, [entries]);

  const inState = (entry: Entry) =>
    stateFilter === "all" || entry[stateFilter] != null;

  const rarityCounts = useMemo(() => {
    const counts = Object.fromEntries(
      RARITY_ORDER.map((r) => [r, 0]),
    ) as Record<MaterialRarity, number>;
    for (const entry of entries) {
      if (stateFilter !== "all" && entry[stateFilter] == null) continue;
      counts[entry.rarity] += 1;
    }
    return counts;
  }, [entries, stateFilter]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    return entries
      .filter((entry) => {
        if (!inState(entry)) return false;
        if (rarityFilter !== "all" && entry.rarity !== rarityFilter) return false;
        if (!q) return true;
        const hay = `${variantsOf(entry)
          .map((variant) => `${variant.name} ${variant.materialType}`)
          .join(" ")} ${entry.category} ${entry.code ?? ""} ${entry.rarity}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 120);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, query, stateFilter, rarityFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const entry of filtered) {
      const key = `${rarityLabel(entry.rarity)} · ${entry.category}`;
      const bucket = map.get(key) ?? [];
      bucket.push(entry);
      map.set(key, bucket);
    }
    return [...map.entries()];
  }, [filtered]);

  function selectVariant(material: MinableMaterial) {
    onChange(material.name, material);
    setQuery(material.name);
    setOpen(false);
  }

  function commitCustom() {
    const next = query.trim();
    if (!next) {
      onChange("");
      return;
    }
    const match = materials.find(
      (material) => normalize(material.name) === normalize(next),
    );
    if (match) {
      selectVariant(match);
      return;
    }
    const base = entries.find((entry) => normalize(entry.name) === normalize(next));
    if (base) {
      selectVariant(defaultVariant(base, stateFilter));
      return;
    }
    if (allowCustom) {
      onChange(next);
      setOpen(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setHighlight((index) =>
        filtered.length === 0 ? 0 : Math.min(index + 1, filtered.length - 1),
      );
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setHighlight((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const chosen = filtered[highlight];
      if (open && chosen) {
        selectVariant(defaultVariant(chosen, stateFilter));
      } else {
        commitCustom();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setQuery(value);
    }
  }

  let optionIndex = -1;

  const filterRows = (
    <>
      <div className="form-filter-row" role="group" aria-label="Material state">
        {(
          [
            ["all", `All (${entries.length})`],
            ["raw", `${formFilterLabel("raw")} (${stateCounts.raw})`],
            ["refined", `${formFilterLabel("refined")} (${stateCounts.refined})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={
              stateFilter === key ? "form-filter-btn active" : "form-filter-btn"
            }
            aria-pressed={stateFilter === key}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setStateFilter(key);
              setHighlight(0);
              setOpen(true);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="form-filter-row rarity-filter-row" role="group" aria-label="Rarity">
        <button
          type="button"
          className={
            rarityFilter === "all" ? "form-filter-btn active" : "form-filter-btn"
          }
          aria-pressed={rarityFilter === "all"}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setRarityFilter("all");
            setHighlight(0);
            setOpen(true);
          }}
        >
          All rarities
        </button>
        {RARITY_ORDER.filter(
          (r) => r !== "unknown" || rarityCounts.unknown > 0,
        ).map((rarity) => (
          <button
            key={rarity}
            type="button"
            className={
              rarityFilter === rarity
                ? `form-filter-btn rarity-btn rarity-btn-${rarity} active`
                : `form-filter-btn rarity-btn rarity-btn-${rarity}`
            }
            aria-pressed={rarityFilter === rarity}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setRarityFilter(rarity);
              setHighlight(0);
              setOpen(true);
            }}
          >
            {rarityLabel(rarity)} ({rarityCounts[rarity]})
          </button>
        ))}
      </div>
    </>
  );

  return (
    <div className="material-selector" ref={rootRef}>
      <input type="hidden" name={name} value={value} required={required} />
      {compact ? null : filterRows}
      <div className="material-selector-control">
        <input
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && filtered[highlight] ? `${listboxId}-opt-${highlight}` : undefined
          }
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setHighlight(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => {
              if (!rootRef.current?.contains(document.activeElement)) {
                commitCustom();
                setOpen(false);
              }
            }, 0);
          }}
          onKeyDown={onKeyDown}
        />
        {value ? (
          <button
            type="button"
            className="material-selector-clear"
            aria-label="Clear material"
            disabled={disabled}
            onClick={() => {
              onChange("");
              setQuery("");
              setOpen(true);
            }}
          >
            ×
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="material-selector-menu" id={listboxId} role="listbox">
          {compact ? filterRows : null}
          {filtered.length === 0 ? (
            <p className="material-selector-empty">
              {allowCustom
                ? "No matches — press Enter to use this name."
                : "No matching materials."}
            </p>
          ) : (
            grouped.map(([groupLabel, items]) => (
              <div key={groupLabel} className="material-selector-group">
                <p className="material-selector-group-label">{groupLabel}</p>
                {items.map((entry) => {
                  optionIndex += 1;
                  const index = optionIndex;
                  const active = index === highlight;
                  return (
                    <div
                      key={entry.key}
                      id={`${listboxId}-opt-${index}`}
                      role="option"
                      aria-selected={active}
                      tabIndex={-1}
                      className={
                        active
                          ? "material-selector-option active"
                          : "material-selector-option"
                      }
                      onMouseEnter={() => setHighlight(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectVariant(defaultVariant(entry, stateFilter))}
                    >
                      <span className="material-selector-option-name">
                        {entry.name}
                        {entry.isGem ? (
                          <span className="stock-gem" role="img" aria-label="Gem">
                            ◆
                          </span>
                        ) : null}
                        <span
                          className={`rarity-badge rarity-badge-${entry.rarity}`}
                        >
                          {rarityLabel(entry.rarity)}
                        </span>
                      </span>
                      <span className="material-selector-option-meta">
                        {entry.code ? `${entry.code} · ` : ""}
                        {entry.category}
                        {FORM_ORDER.filter(
                          (form) => entry[form] != null,
                        ).map((form) => (
                          <button
                            key={form}
                            type="button"
                            tabIndex={-1}
                            className={`form-badge form-badge-${form} material-state-btn`}
                            title={`Use ${entry[form]?.name} (${formLabel(form).toLowerCase()})`}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={(event) => {
                              event.stopPropagation();
                              selectVariant(entry[form] as MinableMaterial);
                            }}
                          >
                            {formLabel(form)}
                          </button>
                        ))}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

export function MinablesStatusBanner({ payload }: { payload: MinablesPayload }) {
  const groups = groupByMaterial(
    payload.materials,
    (material) => material.name,
    (material) => (material.form === "raw" ? "raw" : "refined"),
  );
  const unrefined = groups.filter((group) => group.raw).length;
  const refined = groups.filter((group) => group.refined).length;
  return (
    <p
      className={`minables-status minables-status-${payload.source}`}
      role="status"
    >
      Materials source: UEX · {payload.source} · {groups.length} materials (
      {unrefined} unrefined / {refined} refined)
      {payload.fetchedAt
        ? ` · fetched ${new Date(payload.fetchedAt).toLocaleString()}`
        : ""}
      . {payload.statusMessage}
    </p>
  );
}
