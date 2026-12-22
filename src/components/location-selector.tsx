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
  CONTEXT_LABELS,
  CONTEXT_ORDER,
  locationHasContext,
  SORT_LABELS,
  SORT_ORDER,
  sortLocationOptions,
  SYSTEM_LABELS,
  SYSTEM_ORDER,
  TYPE_LABELS,
  TYPE_ORDER,
} from "@/lib/location-groups";
import type {
  LocationContext,
  LocationOption,
  LocationSortKey,
  LocationSystem,
  LocationType,
} from "@/lib/location-types";

type LocationSelectorBase = {
  locations: LocationOption[];
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  /** Pre-select context chips (e.g. ASOP-only terminal). Empty = all. */
  initialContexts?: LocationContext[];
  /** Hide context filter row when the host already scopes the list. */
  showContextFilter?: boolean;
  showTypeFilter?: boolean;
  showSystemFilter?: boolean;
  showSort?: boolean;
  /** Cap multi-select picks; ignored in single mode. */
  maxSelections?: number;
  "data-testid"?: string;
};

type LocationSelectorSingle = LocationSelectorBase & {
  mode?: "single";
  name?: string;
  value: string;
  onChange: (name: string, location?: LocationOption) => void;
  allowCustom?: boolean;
  selectedIds?: never;
  onSelectionChange?: never;
};

type LocationSelectorMulti = LocationSelectorBase & {
  mode: "multi";
  selectedIds: string[];
  onSelectionChange: (ids: string[], locations: LocationOption[]) => void;
  name?: string;
  value?: never;
  onChange?: never;
  allowCustom?: never;
};

export type LocationSelectorProps =
  | LocationSelectorSingle
  | LocationSelectorMulti;

const MAX_RESULTS = 400;

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function haystack(location: LocationOption): string {
  const contextText = location.contexts
    .map((ctx) => CONTEXT_LABELS[ctx])
    .join(" ");
  return `${location.name} ${location.code ?? ""} ${location.planet} ${location.moon ?? ""} ${location.systemLabel} ${TYPE_LABELS[location.type]} ${contextText}`.toLowerCase();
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

function findById(
  locations: LocationOption[],
  id: string,
): LocationOption | undefined {
  return locations.find((location) => location.id === id);
}

function toggleInList<T>(list: T[], item: T): T[] {
  return list.includes(item)
    ? list.filter((entry) => entry !== item)
    : [...list, item];
}

export function LocationSelector(props: LocationSelectorProps) {
  const {
    locations,
    placeholder = "Search Lyria, Port Tressler, Pyro…",
    id,
    disabled = false,
    initialContexts = [],
    showContextFilter = true,
    showTypeFilter = true,
    showSystemFilter = true,
    showSort = true,
    maxSelections,
    "data-testid": testId,
  } = props;

  const multi = props.mode === "multi";
  const selectedIds = multi ? props.selectedIds : [];
  const singleValue = multi ? "" : props.value;
  const allowCustom = multi ? false : (props.allowCustom ?? true);
  const name = props.name ?? "location";

  const listboxId = useId();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(singleValue);
  const [highlight, setHighlight] = useState(0);
  const [systems, setSystems] = useState<LocationSystem[]>([]);
  const [types, setTypes] = useState<LocationType[]>([]);
  const [contexts, setContexts] =
    useState<LocationContext[]>(initialContexts);
  const [sortKey, setSortKey] = useState<LocationSortKey>("default");

  const [syncedValue, setSyncedValue] = useState(singleValue);
  if (!multi && syncedValue !== singleValue) {
    setSyncedValue(singleValue);
    setQuery(singleValue);
  }

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        if (!multi) setQuery(singleValue);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [multi, singleValue]);

  const inSystem = (location: LocationOption) =>
    systems.length === 0 || systems.includes(location.system);
  const inType = (location: LocationOption) =>
    types.length === 0 || types.includes(location.type);
  const inContext = (location: LocationOption) =>
    locationHasContext(location, contexts);

  const systemCounts = useMemo(() => {
    const counts: Record<LocationSystem, number> = {
      stanton: 0,
      pyro: 0,
      nyx: 0,
      other: 0,
    };
    for (const location of locations) {
      if (inType(location) && inContext(location)) {
        counts[location.system] += 1;
      }
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locations, types, contexts]);

  const typeCounts = useMemo(() => {
    const counts: Record<LocationType, number> = {
      station: 0,
      hub: 0,
      mining: 0,
      outpost: 0,
      gateway: 0,
      other: 0,
    };
    for (const location of locations) {
      if (inSystem(location) && inContext(location)) {
        counts[location.type] += 1;
      }
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locations, systems, contexts]);

  const contextCounts = useMemo(() => {
    const counts: Record<LocationContext, number> = {
      asop: 0,
      admin: 0,
      cargo_elevator: 0,
      poi: 0,
    };
    for (const location of locations) {
      if (!inSystem(location) || !inType(location)) continue;
      for (const ctx of location.contexts) counts[ctx] += 1;
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locations, systems, types]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    const matches = locations.filter((location) => {
      if (!inSystem(location) || !inType(location) || !inContext(location)) {
        return false;
      }
      if (!q || (!multi && q === normalize(singleValue))) return true;
      return haystack(location).includes(q);
    });
    return sortLocationOptions(matches, sortKey).slice(0, MAX_RESULTS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    locations,
    query,
    systems,
    types,
    contexts,
    sortKey,
    multi,
    singleValue,
  ]);

  const grouped = useMemo(() => {
    if (sortKey !== "default") {
      return [["Results", filtered] as const];
    }
    const map = new Map<string, LocationOption[]>();
    for (const location of filtered) {
      const bucket = map.get(location.group) ?? [];
      bucket.push(location);
      map.set(location.group, bucket);
    }
    return [...map.entries()];
  }, [filtered, sortKey]);

  const selectedLocations = useMemo(
    () =>
      selectedIds
        .map((id) => findById(locations, id))
        .filter((location): location is LocationOption => Boolean(location)),
    [locations, selectedIds],
  );

  const typed = query.trim();
  const showCustomOption =
    !multi &&
    allowCustom &&
    typed !== "" &&
    !findExact(locations, typed);
  const customIndex = filtered.length;
  const optionCount = filtered.length + (showCustomOption ? 1 : 0);

  const isCustomValue =
    !multi &&
    singleValue.trim() !== "" &&
    !findExact(locations, singleValue);

  function emitMulti(nextIds: string[]) {
    if (!multi) return;
    const capped =
      typeof maxSelections === "number"
        ? nextIds.slice(0, Math.max(0, maxSelections))
        : nextIds;
    const nextLocations = capped
      .map((id) => findById(locations, id))
      .filter((location): location is LocationOption => Boolean(location));
    props.onSelectionChange(capped, nextLocations);
  }

  function selectLocation(location: LocationOption) {
    if (multi) {
      const already = selectedIds.includes(location.id);
      if (
        !already &&
        typeof maxSelections === "number" &&
        selectedIds.length >= maxSelections
      ) {
        return;
      }
      emitMulti(
        already
          ? selectedIds.filter((id) => id !== location.id)
          : [...selectedIds, location.id],
      );
      return;
    }
    props.onChange(location.name, location);
    setQuery(location.name);
    setOpen(false);
  }

  function selectCustom() {
    if (multi) return;
    const next = query.trim();
    props.onChange(next);
    setQuery(next);
    setOpen(false);
  }

  function commitCustom() {
    if (multi) return;
    const next = query.trim();
    if (!next) {
      props.onChange("");
      return;
    }
    const match = findExact(locations, next);
    if (match) {
      selectLocation(match);
      return;
    }
    if (allowCustom) {
      props.onChange(next);
      setOpen(false);
    } else {
      setQuery(singleValue);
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
      } else if (!multi) {
        commitCustom();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      if (!multi) setQuery(singleValue);
    }
  }

  let optionIndex = -1;
  const atMax =
    multi &&
    typeof maxSelections === "number" &&
    selectedIds.length >= maxSelections;

  return (
    <div
      className={
        multi
          ? "material-selector location-selector location-selector-multi"
          : "material-selector location-selector"
      }
      data-testid={testId}
      ref={rootRef}
    >
      {!multi ? <input type="hidden" name={name} value={singleValue} /> : null}
      {multi && selectedLocations.length > 0 ? (
        <div className="location-selected-chips" aria-label="Selected locations">
          {selectedLocations.map((location) => (
            <button
              key={location.id}
              type="button"
              className="location-chip"
              disabled={disabled}
              onClick={() =>
                emitMulti(selectedIds.filter((id) => id !== location.id))
              }
            >
              <span>{location.name}</span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
          <button
            type="button"
            className="btn-ghost location-clear-all"
            disabled={disabled}
            onClick={() => emitMulti([])}
          >
            Clear all
          </button>
        </div>
      ) : null}
      <div className="material-selector-control">
        <input
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-multiselectable={multi || undefined}
          aria-activedescendant={
            open && optionCount > 0
              ? `${listboxId}-opt-${Math.min(highlight, optionCount - 1)}`
              : undefined
          }
          autoComplete="off"
          disabled={disabled}
          placeholder={
            multi
              ? selectedIds.length
                ? `${selectedIds.length} selected — search to add more`
                : placeholder
              : placeholder
          }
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
                if (!multi) commitCustom();
                setOpen(false);
              }
            }, 0);
          }}
          onKeyDown={onKeyDown}
        />
        {!multi && singleValue ? (
          <button
            type="button"
            className="material-selector-clear"
            aria-label="Clear location"
            disabled={disabled}
            onClick={() => {
              props.onChange("");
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
      {multi && typeof maxSelections === "number" ? (
        <p className="location-custom-note">
          {selectedIds.length} / {maxSelections} selected
          {atMax ? " — limit reached" : ""}
        </p>
      ) : null}

      {open ? (
        <div
          className="material-selector-menu selector-columns"
          onMouseDown={(event) => event.preventDefault()}
        >
          {showSystemFilter || showContextFilter || showSort ? (
            <div className="selector-top-stack">
              {showSystemFilter ? (
                <div
                  className="selector-top"
                  role="group"
                  aria-label="Star system"
                >
                  <button
                    type="button"
                    className={
                      systems.length === 0
                        ? "form-filter-btn active"
                        : "form-filter-btn"
                    }
                    aria-pressed={systems.length === 0}
                    onClick={() => {
                      setSystems([]);
                      setHighlight(0);
                    }}
                  >
                    All systems
                  </button>
                  {SYSTEM_ORDER.filter((system) =>
                    locations.some((location) => location.system === system),
                  ).map((system) => (
                    <button
                      key={system}
                      type="button"
                      className={
                        systems.includes(system)
                          ? "form-filter-btn active"
                          : "form-filter-btn"
                      }
                      aria-pressed={systems.includes(system)}
                      onClick={() => {
                        setSystems((current) => toggleInList(current, system));
                        setHighlight(0);
                      }}
                    >
                      {SYSTEM_LABELS[system]} ({systemCounts[system]})
                    </button>
                  ))}
                </div>
              ) : null}
              {showContextFilter || showSort ? (
                <div
                  className="selector-top selector-top-secondary"
                  role="group"
                  aria-label="Context and sort"
                >
                  {showContextFilter ? (
                    <div
                      className="selector-top-group"
                      role="group"
                      aria-label="Usage context"
                    >
                      <button
                        type="button"
                        className={
                          contexts.length === 0
                            ? "form-filter-btn active"
                            : "form-filter-btn"
                        }
                        aria-pressed={contexts.length === 0}
                        onClick={() => {
                          setContexts([]);
                          setHighlight(0);
                        }}
                      >
                        All contexts
                      </button>
                      {CONTEXT_ORDER.map((ctx) => (
                        <button
                          key={ctx}
                          type="button"
                          className={
                            contexts.includes(ctx)
                              ? "form-filter-btn active"
                              : "form-filter-btn"
                          }
                          aria-pressed={contexts.includes(ctx)}
                          onClick={() => {
                            setContexts((current) =>
                              toggleInList(current, ctx),
                            );
                            setHighlight(0);
                          }}
                        >
                          {CONTEXT_LABELS[ctx]} ({contextCounts[ctx]})
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {showSort ? (
                    <label className="location-sort-control">
                      <span>Sort</span>
                      <select
                        value={sortKey}
                        disabled={disabled}
                        onChange={(event) => {
                          setSortKey(event.target.value as LocationSortKey);
                          setHighlight(0);
                        }}
                      >
                        {SORT_ORDER.map((key) => (
                          <option key={key} value={key}>
                            {SORT_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          {showTypeFilter ? (
            <div className="selector-side">
              <p className="selector-side-title">Location type</p>
              <div
                className="side-filter-list"
                role="group"
                aria-label="Location type"
              >
                <button
                  type="button"
                  className={
                    types.length === 0
                      ? "form-filter-btn active"
                      : "form-filter-btn"
                  }
                  aria-pressed={types.length === 0}
                  onClick={() => {
                    setTypes([]);
                    setHighlight(0);
                  }}
                >
                  All types
                </button>
                {TYPE_ORDER.filter((type) =>
                  locations.some((location) => location.type === type),
                ).map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={
                      types.includes(type)
                        ? "form-filter-btn active"
                        : "form-filter-btn"
                    }
                    aria-pressed={types.includes(type)}
                    onClick={() => {
                      setTypes((current) => toggleInList(current, type));
                      setHighlight(0);
                    }}
                  >
                    {TYPE_LABELS[type]} ({typeCounts[type]})
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div
            className={
              showTypeFilter
                ? "selector-list"
                : "selector-list selector-list-full"
            }
            id={listboxId}
            role="listbox"
            aria-multiselectable={multi || undefined}
          >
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
                  const selected = multi && selectedIds.includes(location.id);
                  const blocked = atMax && !selected;
                  const meta = [
                    location.code,
                    location.moon,
                    ...location.contexts.map((ctx) => CONTEXT_LABELS[ctx]),
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <button
                      key={location.id}
                      type="button"
                      id={`${listboxId}-opt-${index}`}
                      role="option"
                      aria-selected={multi ? selected : active}
                      disabled={blocked}
                      className={[
                        "material-selector-option",
                        active ? "active" : "",
                        selected ? "selected" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onMouseEnter={() => setHighlight(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectLocation(location)}
                    >
                      <span className="material-selector-option-name">
                        {multi ? (
                          <span
                            className={
                              selected
                                ? "location-check checked"
                                : "location-check"
                            }
                            aria-hidden="true"
                          >
                            {selected ? "✓" : ""}
                          </span>
                        ) : null}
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
        </div>
      ) : null}
    </div>
  );
}
