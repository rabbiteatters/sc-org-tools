"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { InventoryRow } from "@/lib/inventory";
import {
  baseMaterialName,
  classifyMaterialForm,
  isGemName,
  isPureName,
  withoutPure,
} from "@/lib/material-form";
import {
  RARITY_ORDER,
  classifyMaterialRarity,
  rarityLabel,
} from "@/lib/material-rarity";
import type { MaterialRarity } from "@/lib/material-rarity";
import type { MinablesPayload } from "@/lib/minable-types";
import type { MiningEntry } from "@/lib/mining-types";
import { BandChip } from "@/components/quality-band";
import { SEARCH_CONTEXT, useMiningSearch } from "@/components/mining-search";
import { useMiningRoute } from "@/lib/mining-route";
import { matchesMaterialSearch, parseSearch, searchIsEmpty } from "@/lib/material-search";
import {
  bandForQuality,
  bandLabel,
  bandTone,
  formatBandRange,
  QUALITY_BANDS,
} from "@/lib/ore-quality-types";

type StockMode = "unrefined" | "refined" | "mixed";

/** stocked: shows its own stock; unrefined: mixed mode fallback; empty: none. */
type StockState = "stocked" | "unrefined" | "empty";

type FormStock = {
  stock: number;
  linkName: string;
  bestQuality: number | null;
  bestQuantity: number;
};

type Material = {
  key: string;
  name: string;
  isGem: boolean;
  isPure: boolean;
  rarity: MaterialRarity;
  /** Null when the material has no refined (or no unrefined) variant at all. */
  refined: FormStock | null;
  unrefined: FormStock | null;
  fallbackLink: string;
};

type StockRow = {
  key: string;
  name: string;
  /** Exact stored material name to open in Storage. */
  linkName: string;
  isGem: boolean;
  isPure: boolean;
  rarity: MaterialRarity;
  /** Which form of the material the cell shows. */
  state: StockState;
  refinedStock: number;
  unrefinedStock: number;
  /** Highest ore quality of the shown form, null if none. */
  bestQuality: number | null;
  /** Quantity logged at that quality, capped at what is left in stock. */
  bestQuantity: number;
};
/** Shortest prefix (min 5 letters) that keeps every label unique. */
function shortLabels(names: string[]): Map<string, string> {
  const labels = new Map<string, string>();
  const take = (name: string, length: number) => name.slice(0, length).trimEnd();
  let length = 5;
  const longest = Math.max(...names.map((name) => name.length), 5);
  let pending = names;
  while (pending.length > 0) {
    const counts = new Map<string, number>();
    for (const name of names) {
      const label = take(name, length).toLowerCase();
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    const next: string[] = [];
    for (const name of pending) {
      const label = take(name, length);
      if (counts.get(label.toLowerCase()) === 1 || length >= longest) {
        labels.set(name, label);
      } else {
        next.push(name);
      }
    }
    pending = next;
    length += 1;
  }
  return labels;
}

type SortKey = "name" | "rarity";
type SortDir = "asc" | "desc";

const MODE_OPTIONS: { key: StockMode; label: string }[] = [
  { key: "unrefined", label: "Unrefined" },
  { key: "refined", label: "Refined" },
  { key: "mixed", label: "Mixed" },
];

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "rarity", label: "Rarity" },
];

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

const UNREFINED_SUFFIX_RE = /\(\s*(ore|raw)\s*\)\s*$/i;

function isUnrefinedName(name: string): boolean {
  return UNREFINED_SUFFIX_RE.test(name) || classifyMaterialForm({ name }) === "raw";
}

type Group = { refined: Set<string>; unrefined: Set<string> };

/**
 * One row per material. Refined and unrefined states ("Quantainium",
 * "Quantainium (Raw)", "Jaclium (Ore)") are grouped together. The cell shows
 * the refined stock when there is any, otherwise the unrefined stock, and is
 * empty only when neither is in storage.
 */
function buildMaterials(
  minables: MinablesPayload,
  inventory: InventoryRow[],
  entries: MiningEntry[],
): Material[] {
  const groups = new Map<string, Group>();
  function add(name: string, unrefined: boolean) {
    const key = baseMaterialName(name).toLowerCase();
    const group = groups.get(key) ?? { refined: new Set(), unrefined: new Set() };
    (unrefined ? group.unrefined : group.refined).add(name);
    groups.set(key, group);
  }
  for (const material of minables.materials) {
    add(material.name, material.form === "raw" || isUnrefinedName(material.name));
  }
  for (const row of inventory) add(row.material_name, isUnrefinedName(row.material_name));

  const stockByName = new Map<string, number>();
  for (const row of inventory) {
    stockByName.set(row.material_name.toLowerCase(), row.available_quantity);
  }
  const entriesByName = new Map<string, MiningEntry[]>();
  for (const entry of entries) {
    const key = entry.material_name.toLowerCase();
    entriesByName.set(key, [...(entriesByName.get(key) ?? []), entry]);
  }

  function summarize(names: string[]) {
    let stock = 0;
    let linkName = names[0] ?? "";
    let linkStock = -1;
    const own: MiningEntry[] = [];
    for (const variant of names) {
      const variantStock = Math.max(stockByName.get(variant.toLowerCase()) ?? 0, 0);
      stock += variantStock;
      if (variantStock > linkStock) {
        linkStock = variantStock;
        linkName = variant;
      }
      own.push(...(entriesByName.get(variant.toLowerCase()) ?? []));
    }
    const qualities = own
      .map((entry) => entry.ore_quality)
      .filter((value): value is number => value != null);
    const bestQuality =
      stock > 0 && qualities.length > 0 ? Math.max(...qualities) : null;
    const atBest =
      bestQuality == null
        ? stock
        : own
            .filter((entry) => entry.ore_quality === bestQuality)
            .reduce((sum, entry) => sum + entry.quantity, 0);
    return { stock, linkName, bestQuality, bestQuantity: Math.min(atBest, stock) };
  }

  const rows: Material[] = [];
  for (const [key, group] of groups) {
    const refinedNames = [...group.refined];
    const unrefinedNames = [...group.unrefined];
    const refined = summarize(refinedNames);
    const unrefined = summarize(unrefinedNames);
    const all = [...refinedNames, ...unrefinedNames];
    const base = baseMaterialName(all[0]);
    const name = all.find((n) => n.toLowerCase() === key) ?? base;

    rows.push({
      key,
      name,
      isGem: isGemName(base),
      isPure: isPureName(base),
      rarity: classifyMaterialRarity(name),
      refined: refinedNames.length > 0 ? refined : null,
      unrefined: unrefinedNames.length > 0 ? unrefined : null,
      fallbackLink: refinedNames[0] ?? unrefinedNames[0] ?? name,
    });
  }  return rows;
}

/** What a material looks like in the chosen mode, or null if it has no such form. */
function project(material: Material, mode: StockMode): StockRow | null {
  const { refined, unrefined } = material;
  const own = mode === "unrefined" ? unrefined : refined;
  if (mode !== "mixed" && !own) return null;
  const base = {
    key: material.key,
    name: material.name,
    isGem: material.isGem,
    isPure: material.isPure,
    rarity: material.rarity,
    refinedStock: refined?.stock ?? 0,
    unrefinedStock: unrefined?.stock ?? 0,
  };
  const empty: StockRow = {
    ...base,
    linkName: own?.linkName ?? material.fallbackLink,
    state: "empty",
    bestQuality: null,
    bestQuantity: 0,
  };
  if (mode === "mixed") {
    if (refined && refined.stock > 0) {
      return { ...base, ...pick(refined), state: "stocked" };
    }
    if (unrefined && unrefined.stock > 0) {
      return { ...base, ...pick(unrefined), state: "unrefined" };
    }
    return empty;
  }
  if (own && own.stock > 0) return { ...base, ...pick(own), state: "stocked" };
  return empty;
}

function pick(form: FormStock) {
  return {
    linkName: form.linkName,
    bestQuality: form.bestQuality,
    bestQuantity: form.bestQuantity,
  };
}

function sortRows(rows: StockRow[], key: SortKey, dir: SortDir): StockRow[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === "rarity") {
      const byRarity = RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity);
      if (a.rarity === "unknown" && b.rarity !== "unknown") return 1;
      if (b.rarity === "unknown" && a.rarity !== "unknown") return -1;
      if (byRarity !== 0) return sign * byRarity;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    }
    return sign * a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

function cellTitle(row: StockRow, mode: StockMode): string {
  const parts = [
    row.name,
    row.isGem ? "Gem" : "Material",
    ...(row.isPure ? ["Pure (separate from the plain material)"] : []),
    rarityLabel(row.rarity),
  ];
  if (row.state === "unrefined") {
    parts.push(
      `Unrefined only: ${formatQty(row.unrefinedStock)} SCU raw/ore in storage, none refined yet`,
    );
  } else if (row.state === "empty") {
    parts.push(
      mode === "unrefined"
        ? "No unrefined in storage"
        : mode === "refined"
          ? "No refined in storage"
          : "None in storage",
    );
  } else if (mode === "mixed" && row.unrefinedStock > 0) {
    parts.push(`Also ${formatQty(row.unrefinedStock)} SCU unrefined`);
  }
  return parts.join(" · ");
}
const MIN_CAP_ROWS = 3;
const MAX_CAP_ROWS = 5;
/** The list gets at most this share of the viewport before it is capped. */
const VIEWPORT_SHARE = 1 / 3;

type Cap = { rows: number; height: number; total: number };

type StockProps = {
  minables: MinablesPayload;
  inventory: InventoryRow[];
  entries: MiningEntry[];
};

/**
 * Top dock: search, mode and sort controls, then the material list. The list
 * is capped to 3-5 rows only when it does not fit in a third of the viewport;
 * "Show all" expands it.
 */
export function StockDock(props: StockProps) {
  const [expanded, setExpanded] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const listId = useId();
  return (
    <section
      className={minimized ? "stock-dock stock-dock-minimized" : "stock-dock"}
      aria-labelledby="dock-heading"
    >
      <h2 id="dock-heading" className="sr-only">
        Material stock
      </h2>
      <StockLists
        {...props}
        listId={listId}
        expanded={expanded}
        onExpandedChange={setExpanded}
        minimized={minimized}
        onMinimizedChange={setMinimized}
      />
    </section>
  );
}
export function StockLists({
  minables,
  inventory,
  entries,
  listId,
  expanded = true,
  onExpandedChange,
  onCappedChange,
  minimized = false,
  onMinimizedChange,
}: StockProps & {
  listId?: string;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onCappedChange?: (capped: boolean) => void;
  minimized?: boolean;
  onMinimizedChange?: (minimized: boolean) => void;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [dir, setDir] = useState<SortDir>("asc");

  const [mode, setMode] = useState<StockMode>("mixed");
  const shared = useMiningSearch();
  const [localQuery, setLocalQuery] = useState("");
  const query = shared?.query ?? localQuery;
  const setQuery = shared?.setQuery ?? setLocalQuery;
  const { tab } = useMiningRoute();
  const searchContext = SEARCH_CONTEXT[tab];
  const [bandsOpen, setBandsOpen] = useState(false);
  const [noComplete, setNoComplete] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const bandsId = useId();
  const bodyId = useId();

  const materials = useMemo(
    () => buildMaterials(minables, inventory, entries),
    [minables, inventory, entries],
  );
  const rows = useMemo(
    () =>
      materials
        .map((material) => project(material, mode))
        .filter((row): row is StockRow => row != null),
    [materials, mode],
  );
  const sorted = useMemo(() => {
    const search = parseSearch(query);
    const matching = searchIsEmpty(search)
      ? rows
      : rows.filter((row) =>
          matchesMaterialSearch(
            { name: row.name, rarity: row.rarity, quality: row.bestQuality, isGem: row.isGem },
            search,
          ),
        );
    return sortRows(matching, sortKey, dir);
  }, [rows, sortKey, dir, query]);
  const completion = useMemo(() => {
    const needle = query.toLowerCase();
    if (noComplete || !needle.trim()) return "";
    const shortest = (candidates: string[]) =>
      candidates
        .filter((name) => name.toLowerCase().startsWith(needle) && name.length > needle.length)
        .sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
    const best =
      shortest(rows.map((row) => row.name)) ??
      (needle.length >= 3 && !/\s/.test(needle)
        ? shortest(RARITY_ORDER.map((rarity) => rarityLabel(rarity)))
        : undefined);
    return best ? best.slice(query.length) : "";
  }, [rows, query, noComplete]);

  useLayoutEffect(() => {
    const input = searchRef.current;
    if (completion && input && document.activeElement === input) {
      input.setSelectionRange(query.length, query.length + completion.length);
    }
  }, [completion, query]);

  const labels = useMemo(
    () =>
      shortLabels([
        ...new Set(materials.map((material) => withoutPure(material.name))),
      ]),
    [materials],
  );
  const gridRef = useRef<HTMLUListElement>(null);
  const [cap, setCap] = useState<Cap | null>(null);

  const measure = useCallback(() => {
    const grid = gridRef.current;
    const first = grid?.firstElementChild as HTMLElement | null;
    if (!grid || !first) {
      setCap(null);
      return;
    }
    if (grid.offsetHeight === 0) return;
    const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
    const cell = first.offsetHeight;
    const pitch = cell + gap;
    const full = grid.offsetHeight;
    const total = Math.max(1, Math.round((full + gap) / pitch));
    const budget = window.innerHeight * VIEWPORT_SHARE;
    if (full <= budget) {
      setCap(null);
      return;
    }
    const fit = Math.floor((budget + gap) / pitch);
    const capRows = Math.min(MAX_CAP_ROWS, Math.max(MIN_CAP_ROWS, fit));
    if (capRows >= total) {
      setCap(null);
      return;
    }
    const next = { rows: capRows, height: capRows * pitch - gap, total };
    setCap((prev) =>
      prev && prev.rows === next.rows && prev.height === next.height && prev.total === next.total
        ? prev
        : next,
    );
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure, sorted.length]);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  useEffect(() => {
    onCappedChange?.(cap != null);
  }, [cap, onCappedChange]);

  const collapsed = cap != null && !expanded;
  const showBody = !minimized;
  const dirLabel =
    sortKey === "name"
      ? dir === "asc"
        ? "A to Z"
        : "Z to A"
      : dir === "asc"
        ? "Common first"
        : "Legendary first";

  return (
    <div
      className="stock-lists"
      data-testid="stock-lists"
      data-minimized={minimized}
      title="Each cell: material, highest quality in storage, quantity in SCU at that quality. Unrefined shows raw/ore stock, Refined shows refined stock, Mixed shows refined and falls back to unrefined (RAW tag) when there is no refined. Greyed out means none."
    >
      <div className="stock-searchbar">
        <input
          ref={searchRef}
          type="search"
          className="stock-search"
          data-testid="stock-search"
          data-context={tab}
          placeholder={searchContext.placeholder}
          title={searchContext.title}
          aria-label={searchContext.label}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={query + completion}
          onChange={(event) => {
            const native = event.nativeEvent as InputEvent;
            setNoComplete(Boolean(native.inputType?.startsWith("delete")));
            setQuery(event.target.value);
          }}
          onKeyDown={(event) => {
            if (!completion) return;
            if (event.key === "Enter" || event.key === "ArrowRight" || event.key === "Tab") {
              if (event.key !== "Tab") event.preventDefault();
              setQuery(query + completion);
              setNoComplete(true);
            }
          }}
        />
        {showBody ? (
        <button
          type="button"
          className={bandsOpen ? "stock-seg-btn stock-bands-btn active" : "stock-seg-btn stock-bands-btn"}
          data-testid="stock-bands-toggle"
          aria-expanded={bandsOpen}
          aria-controls={bandsId}
          title="Quality band reference"
          onClick={() => setBandsOpen((open) => !open)}
        >
          Bands <span aria-hidden="true">{bandsOpen ? "▴" : "▾"}</span>
        </button>
        ) : null}
        {onMinimizedChange ? (
          <button
            type="button"
            className="stock-seg-btn stock-minimize-btn"
            data-testid="stock-minimize"
            aria-expanded={!minimized}
            aria-controls={bodyId}
            aria-label={minimized ? "Expand material dock" : "Minimize material dock"}
            title={minimized ? "Show the material list again" : "Minimize, keep only the search bar"}
            onClick={() => onMinimizedChange(!minimized)}
          >
            <span aria-hidden="true">{minimized ? "▾" : "▴"}</span>
          </button>
        ) : null}
      </div>
      <div id={bodyId} className="stock-body" hidden={!showBody}>
      <div className="stock-toolbar">
        <div className="stock-controls">
          <div className="stock-seg" role="group" aria-label="Dock mode" data-testid="stock-mode">
            {MODE_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={mode === option.key}
                className={mode === option.key ? "stock-seg-btn active" : "stock-seg-btn"}
                onClick={() => setMode(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="stock-controls stock-tools">
          <div className="stock-seg stock-seg-sort" role="group" aria-label="Sort dock">
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={sortKey === option.key}
                className={sortKey === option.key ? "stock-seg-btn active" : "stock-seg-btn"}
                onClick={() => setSortKey(option.key)}
              >
                {option.label}
              </button>
            ))}
            <button
              type="button"
              className="stock-seg-btn stock-seg-dir"
              data-testid="stock-sort-dir"
              aria-label={`Order: ${dirLabel}. Click to reverse.`}
              title={dirLabel}
              onClick={() => setDir((current) => (current === "asc" ? "desc" : "asc"))}
            >
              <span aria-hidden="true">{dir === "asc" ? "▲" : "▼"}</span>
            </button>
          </div>
        </div>
      </div>
      {bandsOpen ? (
        <ul
          id={bandsId}
          className="stock-band-ref"
          data-testid="stock-band-ref"
          aria-label="Quality bands"
        >
          {QUALITY_BANDS.map((band) => (
            <li key={band.band} className={bandTone(band.band)}>
              <BandChip band={band.band} />
              <span className="stock-band-range">{formatBandRange(band)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div
        className={collapsed ? "stock-viewport stock-viewport-capped" : "stock-viewport"}
        style={collapsed && cap ? { maxHeight: cap.height } : undefined}
        data-testid="stock-viewport"
        data-capped={collapsed ? "true" : "false"}
      >
      <ul
        ref={gridRef}
        id={listId}
        className="stock-grid"
        aria-label="Materials: unrefined and refined"
        onFocus={collapsed ? () => onExpandedChange?.(true) : undefined}
      >
        {sorted.map((row) => (
          <li
            key={row.key}
            className={`stock-cell rarity-badge-${row.rarity} stock-cell-${row.state}`}
          >
            <a
              className="stock-name storage-link"
              href={`#storage/${encodeURIComponent(row.linkName)}`}
              aria-label={row.name}
              title={cellTitle(row, mode)}
            >
              <span className="stock-name-text" aria-hidden="true">
                {labels.get(withoutPure(row.name)) ?? withoutPure(row.name)}
              </span>
              {row.isPure ? (
                <span className="stock-pure" role="img" aria-label="Pure">
                  PURE
                </span>
              ) : null}
              {row.isGem ? (
                <span className="stock-gem" role="img" aria-label="Gem">
                  ◆
                </span>
              ) : null}
              {row.state === "unrefined" ? (
                <span className="stock-raw" role="img" aria-label="Unrefined">
                  RAW
                </span>
              ) : null}
            </a>
            <span className="stock-quality">
              {row.bestQuality != null ? (
                <>
<span className="stock-q" title={`Quality ${row.bestQuality}`}>{row.bestQuality}Q</span>
<span className={`stock-band band-badge ${bandTone(bandForQuality(row.bestQuality).band)}`} title={`Quality ${row.bestQuality}`}>{bandLabel(bandForQuality(row.bestQuality).band)}</span>
</>
              ) : (
                "–"
              )}
            </span>
            <span
              className="stock-qty"
              title={`${formatQty(row.bestQuantity)} SCU${mode === "unrefined" || row.state === "unrefined" ? " (unrefined)" : ""}`}
            >
              {formatQty(row.bestQuantity)}
              <span className="stock-unit"> SCU</span>
            </span>
          </li>
        ))}
      </ul>
      </div>
      {cap != null && onExpandedChange ? (
        <button
          type="button"
          className="stock-more"
          data-testid="stock-more"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => onExpandedChange(!expanded)}
        >
          {expanded ? "Show less" : `Show all ${sorted.length} materials`}
        </button>
      ) : null}
      </div>
    </div>
  );
}