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
import { RarityRange } from "@/components/rarity-range";

type MaterialSelectorProps = {
  name?: string;
  value: string;
  /** What the input shows for the chosen material, e.g. "Iron (Ore)"; defaults to value. */
  displayValue?: string;
  onChange: (name: string, material?: MinableMaterial) => void;
  materials: MinableMaterial[];
  required?: boolean;
  placeholder?: string;
  id?: string;
  allowCustom?: boolean;
  disabled?: boolean;
  /** Ore or gem the dropdown starts filtered to; both can be toggled on. */
  kind?: MaterialKind;
  onKindChange?: (kind: MaterialKind) => void;
  /** State a row click picks when the material has it (the entry's refined/unrefined choice). */
  preferredForm?: MaterialForm;
  invalid?: boolean;
};

export type MaterialKind = "ore" | "gem";

const RANGE_RARITIES = RARITY_ORDER.filter((rarity) => rarity !== "unknown");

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

/** Refined when it exists; the state chips on each option pick the other one. */
function defaultVariant(group: Entry, preferred?: MaterialForm): MinableMaterial {
  return ((preferred && group[preferred]) ?? group.refined ?? group.raw) as MinableMaterial;
}

export function MaterialSelector({
  name = "materialName",
  value,
  displayValue,
  onChange,
  materials,
  required = false,
  placeholder = "Search materials…",
  id,
  allowCustom = true,
  disabled = false,
  kind,
  onKindChange,
  preferredForm,
  invalid = false,
}: MaterialSelectorProps) {
  const listboxId = useId();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const shown = value ? (displayValue ?? value) : "";
  const [query, setQuery] = useState(shown);
  const [highlight, setHighlight] = useState(0);
  const [rarityLow, setRarityLow] = useState(0);
  const [rarityHigh, setRarityHigh] = useState(RANGE_RARITIES.length - 1);
  const [includeUnknown, setIncludeUnknown] = useState(true);
  const [kinds, setKinds] = useState<MaterialKind[]>(kind ? [kind] : ["ore", "gem"]);

  const toggleIn = <T,>(list: T[], item: T) =>
    list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];

  const chooseKinds = (next: MaterialKind[]) => {
    setKinds(next);
    if (next.length === 1) onKindChange?.(next[0]);
    setHighlight(0);
    setOpen(true);
  };

  const chooseRange = (low: number, high: number) => {
    setRarityLow(low);
    setRarityHigh(high);
    setHighlight(0);
    setOpen(true);
  };

  const inKind = (entry: Entry) => kinds.includes(entry.isGem ? "gem" : "ore");

  const inRarity = (entry: Entry) => {
    if (entry.rarity === "unknown") return includeUnknown;
    const index = RANGE_RARITIES.indexOf(entry.rarity);
    return index >= rarityLow && index <= rarityHigh;
  };

  useEffect(() => {
    setQuery(shown);
  }, [shown]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery(shown);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [shown]);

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

  const rarityCounts = useMemo(() => {
    const counts = Object.fromEntries(
      RARITY_ORDER.map((r) => [r, 0]),
    ) as Record<MaterialRarity, number>;
    for (const entry of entries) {
      if (!inKind(entry)) continue;
      counts[entry.rarity] += 1;
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, kinds]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    return entries
      .filter((entry) => {
        if (!inKind(entry)) return false;
        if (!inRarity(entry)) return false;
        if (!q) return true;
        const hay = `${variantsOf(entry)
          .map((variant) => `${variant.name} ${variant.materialType}`)
          .join(" ")} ${entry.category} ${entry.code ?? ""} ${entry.rarity}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 120);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, query, rarityLow, rarityHigh, includeUnknown, kinds]);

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
    const base = entries.find((entry) => normalize(entry.name) === normalize(next));
    if (base) {
      selectVariant(defaultVariant(base, preferredForm));
      return;
    }
    const match = materials.find(
      (material) => normalize(material.name) === normalize(next),
    );
    if (match) {
      selectVariant(match);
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
        selectVariant(defaultVariant(chosen, preferredForm));
      } else {
        commitCustom();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setQuery(shown);
    }
  }

  let optionIndex = -1;

  const kindCount = (wanted: MaterialKind) =>
    entries.filter((entry) => (wanted === "gem") === entry.isGem).length;
  const kindOptions: [MaterialKind, string][] = [
    ["ore", "Ore"],
    ["gem", "Gem"],
  ];

  const typeTabs = (
    <div className="selector-top selector-top-even" role="group" aria-label="Material type">
      {kindOptions.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className="category-chip"
          aria-pressed={kinds.includes(key)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => chooseKinds(toggleIn(kinds, key))}
        >
          <span>{label}</span>
          <span className="category-count">{kindCount(key)}</span>
        </button>
      ))}
    </div>
  );

  const sideFilters = (
    <div className="selector-side">
      <p className="selector-side-title">Rarity</p>
      <RarityRange
        label="Rarity range"
        stops={RANGE_RARITIES.map((rarity) => ({
          key: rarity,
          label: rarityLabel(rarity),
          count: rarityCounts[rarity],
        }))}
        low={rarityLow}
        high={rarityHigh}
        onChange={chooseRange}
      />
      {rarityCounts.unknown > 0 ? (
        <label
          className="category-option rarity-btn rarity-btn-unknown"
          onMouseDown={(event) => event.preventDefault()}
        >
          <input
            type="checkbox"
            checked={includeUnknown}
            onChange={() => {
              setIncludeUnknown((current) => !current);
              setHighlight(0);
              setOpen(true);
            }}
          />
          <span>
            <span className="rarity-badge rarity-badge-unknown">{rarityLabel("unknown")}</span>
          </span>
          <span className="category-count">{rarityCounts.unknown}</span>
        </label>
      ) : null}
    </div>
  );

  return (
    <div className="material-selector" ref={rootRef}>
      <input type="hidden" name={name} value={value} required={required} />
      <div className={invalid ? "material-selector-control is-invalid" : "material-selector-control"}>
        <input
          id={inputId}
          aria-invalid={invalid || undefined}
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
            const untouched = query === shown;
            window.setTimeout(() => {
              if (!rootRef.current?.contains(document.activeElement)) {
                if (!untouched) commitCustom();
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
        <div
          className="material-selector-menu selector-columns"
          onMouseDown={(event) => event.preventDefault()}
        >
          {typeTabs}
          {sideFilters}
          <div className="selector-list" id={listboxId} role="listbox">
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
                      onClick={() => selectVariant(defaultVariant(entry, preferredForm))}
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
