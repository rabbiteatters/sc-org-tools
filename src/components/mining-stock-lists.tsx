"use client";

import { useMemo, useState } from "react";
import { BandBadge } from "@/components/quality-band";
import type { InventoryRow } from "@/lib/inventory";
import { baseMaterialName, classifyMaterialForm } from "@/lib/material-form";
import { RARITY_ORDER, classifyMaterialRarity, rarityLabel } from "@/lib/material-rarity";
import type { MaterialRarity } from "@/lib/material-rarity";
import type { MinablesPayload } from "@/lib/minable-types";
import type { MiningEntry } from "@/lib/mining-types";

type StockState = "refined" | "unrefined" | "empty";

type StockRow = {
  key: string;
  name: string;
  /** Exact stored material name to open in Storage. */
  linkName: string;
  isGem: boolean;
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
 * One row per material. Refined, gem and unrefined variants ("Quantainium",
 * "Quantainium (Raw)", "Jaclium (Ore)") are grouped together. The cell shows
 * the refined stock when there is any, otherwise the unrefined stock, and is
 * empty only when neither is in storage.
 */
function buildRows(
  minables: MinablesPayload,
  inventory: InventoryRow[],
  entries: MiningEntry[],
): StockRow[] {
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

  const rows: StockRow[] = [];
  for (const [key, group] of groups) {
    const refinedNames = [...group.refined];
    const unrefinedNames = [...group.unrefined];
    const refined = summarize(refinedNames);
    const unrefined = summarize(unrefinedNames);
    const all = [...refinedNames, ...unrefinedNames];
    const base = baseMaterialName(all[0]);
    const name = all.find((n) => n.toLowerCase() === key) ?? base;

    const state: StockState =
      refined.stock > 0 ? "refined" : unrefined.stock > 0 ? "unrefined" : "empty";
    const shown = state === "unrefined" ? unrefined : refined;
    rows.push({
      key,
      name,
      linkName:
        state === "empty" ? (refinedNames[0] ?? unrefinedNames[0] ?? name) : shown.linkName,
      isGem: classifyMaterialForm({ name: base }) === "gem",
      rarity: classifyMaterialRarity(name),
      state,
      refinedStock: refined.stock,
      unrefinedStock: unrefined.stock,
      bestQuality: state === "empty" ? null : shown.bestQuality,
      bestQuantity: state === "empty" ? 0 : shown.bestQuantity,
    });
  }
  return rows;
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

function cellTitle(row: StockRow): string {
  const parts = [row.name, row.isGem ? "Gem" : "Material", rarityLabel(row.rarity)];
  if (row.state === "unrefined") {
    parts.push(
      `Unrefined only: ${formatQty(row.unrefinedStock)} SCU raw/ore in storage, none refined yet`,
    );
  } else if (row.state === "empty") {
    parts.push("None in storage");
  } else if (row.unrefinedStock > 0) {
    parts.push(`Also ${formatQty(row.unrefinedStock)} SCU unrefined`);
  }
  return parts.join(" · ");
}
export function StockLists({
  minables,
  inventory,
  entries,
}: {
  minables: MinablesPayload;
  inventory: InventoryRow[];
  entries: MiningEntry[];
}) {
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [dir, setDir] = useState<SortDir>("asc");

  const rows = useMemo(
    () => buildRows(minables, inventory, entries),
    [minables, inventory, entries],
  );
  const sorted = useMemo(
    () => sortRows(rows, sortKey, dir),
    [rows, sortKey, dir],
  );
  const labels = useMemo(
    () => shortLabels(rows.map((row) => row.name)),
    [rows],
  );
  const refinedCount = rows.filter((row) => row.state === "refined").length;
  const unrefinedCount = rows.filter((row) => row.state === "unrefined").length;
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
      title="Each cell: material, highest quality in storage, quantity in SCU at that quality. Refined and unrefined stock are grouped; the refined stock is shown, or the unrefined stock (RAW tag) when there is no refined. Greyed out means none refined."
    >
      <div className="stock-toolbar">
        <span className="stock-count">
          {refinedCount} refined · {unrefinedCount} unrefined · {rows.length} total
          <span className="stock-hint">
            {" "}· grey = none refined; RAW = unrefined stock only · hover a name for details
          </span>
        </span>
        <div className="filter-group" role="group" aria-label="Sort summary">
          <span className="filter-label">Sort</span>
          {SORT_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={sortKey === option.key}
              className={
                sortKey === option.key
                  ? "form-filter-btn active"
                  : "form-filter-btn"
              }
              onClick={() => setSortKey(option.key)}
            >
              {option.label}
            </button>
          ))}
          <button
            type="button"
            className="form-filter-btn"
            data-testid="stock-sort-dir"
            aria-label={`Order: ${dirLabel}. Click to reverse.`}
            onClick={() => setDir((current) => (current === "asc" ? "desc" : "asc"))}
          >
            <span aria-hidden="true">{dir === "asc" ? "▲" : "▼"}</span> {dirLabel}
          </button>
        </div>
      </div>
      <ul className="stock-grid" aria-label="Materials: refined, gems and unrefined">
        {sorted.map((row) => (
          <li
            key={row.key}
            className={`stock-cell rarity-badge-${row.rarity} stock-cell-${row.state}`}
          >
            <a
              className="stock-name storage-link"
              href={`#storage/${encodeURIComponent(row.linkName)}`}
              aria-label={row.name}
              title={cellTitle(row)}
            >
              <span className="stock-name-text" aria-hidden="true">
                {labels.get(row.name) ?? row.name}
              </span>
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
                <BandBadge quality={row.bestQuality} />
              ) : (
                "–"
              )}
            </span>
            <span
              className="stock-qty"
              title={`${formatQty(row.bestQuantity)} SCU${row.state === "unrefined" ? " (unrefined)" : ""}`}
            >
              {formatQty(row.bestQuantity)}
              <span className="stock-unit"> SCU</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}