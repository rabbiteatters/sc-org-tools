"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { SYSTEM_LABELS, SYSTEM_ORDER } from "@/lib/location-groups";
import type {
  LocationOption,
  LocationSystem,
} from "@/lib/location-types";

type LocationSelectorProps = {
  name?: string;
  value: string;
  onChange: (name: string, location?: LocationOption) => void;
  locations: LocationOption[];
  placeholder?: string;
  id?: string;
  allowCustom?: boolean;
  disabled?: boolean;
};

type SystemFilter = "all" | LocationSystem;

const MAX_RESULTS = 150;

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function haystack(location: LocationOption): string {
  return `${location.name} ${location.code ?? ""} ${location.planet} ${location.moon ?? ""} ${location.systemLabel}`.toLowerCase();
}

function findExact(
  locations: LocationOption[],
  value: string,
): LocationOption | undefined {
  const needle = normalize(value);
  if (!needle) return undefined;
  return locations.find(
    (location) =>
      normalize(location.name) === needle ||
      (location.code !== null && normalize(location.code) === needle),
  );
}

export function LocationSelector({
  name = "location",
  value,
  onChange,
  locations,
  placeholder = "Search Lyria, Port Tressler, Pyro…",
  id,
  allowCustom = true,
  disabled = false,
}: LocationSelectorProps) {
  const listboxId = useId();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [highlight, setHighlight] = useState(0);
  const [systemFilter, setSystemFilter] = useState<SystemFilter>("all");

  const [syncedValue, setSyncedValue] = useState(value);
  if (syncedValue !== value) {
    setSyncedValue(value);
    setQuery(value);
  }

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

  const systemCounts = useMemo(() => {
    const counts: Record<LocationSystem, number> = {
      stanton: 0,
      pyro: 0,
      nyx: 0,
      other: 0,
    };
    for (const location of locations) counts[location.system] += 1;
    return counts;
  }, [locations]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    const matches = locations.filter((location) => {
      if (systemFilter !== "all" && location.system !== systemFilter) {
        return false;
      }
      if (!q || q === normalize(value)) return true;
      return haystack(location).includes(q);
    });
    return matches.slice(0, MAX_RESULTS);
  }, [locations, query, systemFilter, value]);

  const grouped = useMemo(() => {
    const map = new Map<string, LocationOption[]>();
    for (const location of filtered) {
      const bucket = map.get(location.group) ?? [];
      bucket.push(location);
      map.set(location.group, bucket);
    }
    return [...map.entries()];
  }, [filtered]);

  const typed = query.trim();
  const showCustomOption =
    allowCustom && typed !== "" && !findExact(locations, typed);
  const customIndex = filtered.length;
  const optionCount = filtered.length + (showCustomOption ? 1 : 0);

  const isCustomValue =
    value.trim() !== "" && !findExact(locations, value);

  function selectLocation(location: LocationOption) {
    onChange(location.name, location);
    setQuery(location.name);
    setOpen(false);
  }

  function selectCustom() {
    const next = query.trim();
    onChange(next);
    setQuery(next);
    setOpen(false);
  }

  function commitCustom() {
    const next = query.trim();
    if (!next) {
      onChange("");
      return;
    }
    const match = findExact(locations, next);
    if (match) {
      selectLocation(match);
      return;
    }
    if (allowCustom) {
      onChange(next);
      setOpen(false);
    } else {
      setQuery(value);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setHighlight((index) =>
        optionCount === 0 ? 0 : Math.min(index + 1, optionCount - 1),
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
      if (open && highlight < filtered.length && filtered[highlight]) {
        selectLocation(filtered[highlight]);
      } else if (open && showCustomOption && highlight === customIndex) {
        selectCustom();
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
    <div className="material-selector location-selector" ref={rootRef}>
      <input type="hidden" name={name} value={value} />
      <div
        className="form-filter-row"
        role="group"
        aria-label="Star system"
      >
        <button
          type="button"
          className={
            systemFilter === "all"
              ? "form-filter-btn active"
              : "form-filter-btn"
          }
          aria-pressed={systemFilter === "all"}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setSystemFilter("all");
            setHighlight(0);
            setOpen(true);
          }}
        >
          All ({locations.length})
        </button>
        {SYSTEM_ORDER.filter((system) => systemCounts[system] > 0).map(
          (system) => (
            <button
              key={system}
              type="button"
              className={
                systemFilter === system
                  ? "form-filter-btn active"
                  : "form-filter-btn"
              }
              aria-pressed={systemFilter === system}
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setSystemFilter(system);
                setHighlight(0);
                setOpen(true);
              }}
            >
              {SYSTEM_LABELS[system]} ({systemCounts[system]})
            </button>
          ),
        )}
      </div>
      <div className="material-selector-control">
        <input
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && optionCount > 0
              ? `${listboxId}-opt-${Math.min(highlight, optionCount - 1)}`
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
            aria-label="Clear location"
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
      {isCustomValue ? (
        <p className="location-custom-note">
          <span className="form-badge form-badge-custom">Other / custom</span>
          Not in the location list — kept as typed.
        </p>
      ) : null}

      {open ? (
        <div className="material-selector-menu" id={listboxId} role="listbox">
          {optionCount === 0 ? (
            <p className="material-selector-empty">No matching locations.</p>
          ) : null}
          {grouped.map(([groupLabel, items]) => (
            <div key={groupLabel} className="material-selector-group">
              <p className="material-selector-group-label">{groupLabel}</p>
              {items.map((location) => {
                optionIndex += 1;
                const index = optionIndex;
                const active = index === highlight;
                const meta = [location.code, location.moon]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <button
                    key={location.id}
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
                    onClick={() => selectLocation(location)}
                  >
                    <span className="material-selector-option-name">
                      {location.name}
                    </span>
                    {meta ? (
                      <span className="material-selector-option-meta">
                        {meta}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
          {showCustomOption ? (
            <div className="material-selector-group">
              <p className="material-selector-group-label">Other / custom</p>
              <button
                type="button"
                id={`${listboxId}-opt-${customIndex}`}
                role="option"
                aria-selected={highlight === customIndex}
                className={
                  highlight === customIndex
                    ? "material-selector-option active"
                    : "material-selector-option"
                }
                onMouseEnter={() => setHighlight(customIndex)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={selectCustom}
              >
                <span className="material-selector-option-name">
                  Use “{typed}”
                </span>
                <span className="material-selector-option-meta">
                  Custom location (not in list)
                </span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
