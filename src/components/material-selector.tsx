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
  FORM_ORDER,
  type MaterialForm,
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
};

type FormFilter = "all" | MaterialForm;
type RarityFilter = "all" | MaterialRarity;

function normalize(value: string): string {
  return value.trim().toLowerCase();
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
}: MaterialSelectorProps) {
  const listboxId = useId();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [highlight, setHighlight] = useState(0);
  const [formFilter, setFormFilter] = useState<FormFilter>("all");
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

  const formCounts = useMemo(() => {
    const counts = { raw: 0, refined: 0, gem: 0 };
    for (const m of materials) counts[m.form] += 1;
    return counts;
  }, [materials]);

  const rarityCounts = useMemo(() => {
    const counts = Object.fromEntries(
      RARITY_ORDER.map((r) => [r, 0]),
    ) as Record<MaterialRarity, number>;
    for (const m of materials) {
      if (formFilter !== "all" && m.form !== formFilter) continue;
      counts[m.rarity] += 1;
    }
    return counts;
  }, [materials, formFilter]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    const list = materials.filter((material) => {
      if (formFilter !== "all" && material.form !== formFilter) return false;
      if (rarityFilter !== "all" && material.rarity !== rarityFilter) {
        return false;
      }
      if (!q) return true;
      const hay =
        `${material.name} ${material.category} ${material.code ?? ""} ${material.materialType} ${material.form} ${material.rarity}`.toLowerCase();
      return hay.includes(q);
    });
    return list.slice(0, 120);
  }, [materials, query, formFilter, rarityFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, MinableMaterial[]>();
    for (const material of filtered) {
      const key = `${formFilterLabel(material.form)} · ${rarityLabel(material.rarity)} · ${material.category}`;
      const bucket = map.get(key) ?? [];
      bucket.push(material);
      map.set(key, bucket);
    }
    // Stable order: form → rarity → category
    return [...map.entries()].sort(([a], [b]) => {
      const [aForm, aRarity] = a.split(" · ");
      const [bForm, bRarity] = b.split(" · ");
      const formDiff =
        FORM_ORDER.indexOf(
          FORM_ORDER.find((f) => formFilterLabel(f) === aForm) ?? "refined",
        ) -
        FORM_ORDER.indexOf(
          FORM_ORDER.find((f) => formFilterLabel(f) === bForm) ?? "refined",
        );
      if (formDiff !== 0) return formDiff;
      return (
        RARITY_ORDER.indexOf(
          RARITY_ORDER.find((r) => rarityLabel(r) === aRarity) ?? "unknown",
        ) -
        RARITY_ORDER.indexOf(
          RARITY_ORDER.find((r) => rarityLabel(r) === bRarity) ?? "unknown",
        )
      );
    });
  }, [filtered]);

  const flatOptions = filtered;

  function selectMaterial(material: MinableMaterial) {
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
      selectMaterial(match);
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
        flatOptions.length === 0
          ? 0
          : Math.min(index + 1, flatOptions.length - 1),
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
      const chosen = flatOptions[highlight];
      if (open && chosen) {
        selectMaterial(chosen);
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

  return (
    <div className="material-selector" ref={rootRef}>
      <input type="hidden" name={name} value={value} required={required} />
      <div className="form-filter-row" role="group" aria-label="Material category">
        {(
          [
            ["all", `All (${materials.length})`],
            ["raw", `Raw (${formCounts.raw})`],
            ["refined", `Refined (${formCounts.refined})`],
            ["gem", `Gems (${formCounts.gem})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={
              formFilter === key
                ? "form-filter-btn active"
                : "form-filter-btn"
            }
            aria-pressed={formFilter === key}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setFormFilter(key);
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
            rarityFilter === "all"
              ? "form-filter-btn active"
              : "form-filter-btn"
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
      <div className="material-selector-control">
        <input
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && flatOptions[highlight]
              ? `${listboxId}-opt-${highlight}`
              : undefined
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
          {flatOptions.length === 0 ? (
            <p className="material-selector-empty">
              {allowCustom
                ? "No matches — press Enter to use this name."
                : "No matching materials."}
            </p>
          ) : (
            grouped.map(([groupLabel, items]) => (
              <div key={groupLabel} className="material-selector-group">
                <p className="material-selector-group-label">{groupLabel}</p>
                {items.map((material) => {
                  optionIndex += 1;
                  const index = optionIndex;
                  const active = index === highlight;
                  return (
                    <button
                      key={material.id}
                      type="button"
                      id={`${listboxId}-opt-${index}`}
                      role="option"
                      aria-selected={active}
                      className={
                        active
                          ? "material-selector-option active"
                          : "material-selector-option"
                      }
                      onMouseEnter={() => setHighlight(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectMaterial(material)}
                    >
                      <span className="material-selector-option-name">
                        {material.name}
                        <span
                          className={`form-badge form-badge-${material.form}`}
                        >
                          {formLabel(material.form)}
                        </span>
                        <span
                          className={`rarity-badge rarity-badge-${material.rarity}`}
                        >
                          {rarityLabel(material.rarity)}
                        </span>
                      </span>
                      <span className="material-selector-option-meta">
                        {material.code ? `${material.code} · ` : ""}
                        {material.category}
                      </span>
                    </button>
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
  const raw = payload.materials.filter((m) => m.form === "raw").length;
  const refined = payload.materials.filter((m) => m.form === "refined").length;
  const gem = payload.materials.filter((m) => m.form === "gem").length;
  return (
    <p
      className={`minables-status minables-status-${payload.source}`}
      role="status"
    >
      Materials source: UEX · {payload.source} · {payload.count} extractable (
      {raw} raw / {refined} refined / {gem} gems)
      {payload.fetchedAt
        ? ` · fetched ${new Date(payload.fetchedAt).toLocaleString()}`
        : ""}
      . {payload.statusMessage}
    </p>
  );
}
