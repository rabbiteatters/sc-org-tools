"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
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

  const filtered = useMemo(() => {
    const q = normalize(query);
    const list = !q
      ? materials
      : materials.filter((material) => {
          const hay =
            `${material.name} ${material.category} ${material.code ?? ""} ${material.materialType}`.toLowerCase();
          return hay.includes(q);
        });
    return list.slice(0, 80);
  }, [materials, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, MinableMaterial[]>();
    for (const material of filtered) {
      const bucket = map.get(material.category) ?? [];
      bucket.push(material);
      map.set(material.category, bucket);
    }
    return [...map.entries()];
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
            grouped.map(([category, items]) => (
              <div key={category} className="material-selector-group">
                <p className="material-selector-group-label">{category}</p>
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
                      </span>
                      <span className="material-selector-option-meta">
                        {material.code ? `${material.code} · ` : ""}
                        {material.materialType}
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
  return (
    <p
      className={`minables-status minables-status-${payload.source}`}
      role="status"
    >
      Materials source: UEX · {payload.source} · {payload.count} extractable
      {payload.fetchedAt
        ? ` · fetched ${new Date(payload.fetchedAt).toLocaleString()}`
        : ""}
      . {payload.statusMessage}
    </p>
  );
}
