"use client";

import { useMemo, useState } from "react";
import { BandBadge } from "@/components/quality-band";
import type { InventoryRow } from "@/lib/inventory";
import { baseMaterialName, classifyMaterialForm } from "@/lib/material-form";
import { classifyMaterialRarity, rarityLabel } from "@/lib/material-rarity";
import type { MaterialRarity } from "@/lib/material-rarity";
import type { MinablesPayload } from "@/lib/minable-types";
import type { MiningEntry } from "@/lib/mining-types";

type StockRow = {
  key: string;
  name: string;
  /** Exact stored material name to open in Storage. */
  linkName: string;
  isGem: boolean;
  rarity: MaterialRarity;
  inStock: boolean;
  /** Highest ore quality in storage, null if none. */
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

type SortKey = "name" | "quality";
type SortDir = "asc" | "desc";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "quality", label: "Quality" },
];

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/**
 * One row per refined material or gem (catalog plus anything logged under
 * another name). Form variants such as "Jaclium" and "Jaclium (Ore)" are one
 * row: stock and quality are combined.
 */
function buildRows(
  minables: MinablesPayload,
  inventory: InventoryRow[],
  entries: MiningEntry[],
): StockRow[] {
  const variants = new Map<string, Set<string>>();
  function addVariant(name: string) {
    if (classifyMaterialForm({ name }) === "raw") return;
    const key = baseMaterialName(name).toLowerCase();
    const set = variants.get(key) ?? new Set<string>();
    set.add(name);
    variants.set(key, set);
  }
  for (const material of minables.materials) {
    if (material.form !== "raw") addVariant(material.name);
  }
  for (const row of inventory) addVariant(row.material_name);

  const stockByName = new Map<string, number>();
  for (const row of inventory) {
    stockByName.set(row.material_name.toLowerCase(), row.available_quantity);
  }
  const entriesByName = new Map<string, MiningEntry[]>();
  for (const entry of entries) {
    const key = entry.material_name.toLowerCase();
    entriesByName.set(key, [...(entriesByName.get(key) ?? []), entry]);
  }

  const rows: StockRow[] = [];
  for (const [key, names] of variants) {
    const list = [...names];
    const base = baseMaterialName(list[0]);
    const name = list.find((n) => n.toLowerCase() === key) ?? base;

    let stock = 0;
    let linkName = name;
    let linkStock = -1;
    const own: MiningEntry[] = [];
    for (const variant of list) {
      const variantStock = Math.max(stockByName.get(variant.toLowerCase()) ?? 0, 0);
      stock += variantStock;
      if (variantStock > linkStock) {
        linkStock = variantStock;
        linkName = variant;
      }
      own.push(...(entriesByName.get(variant.toLowerCase()) ?? []));
    }

    const inStock = stock > 0;
    const qualities = own
      .map((entry) => entry.ore_quality)
      .filter((value): value is number => value != null);
    const bestQuality =
      inStock && qualities.length > 0 ? Math.max(...qualities) : null;
    const atBest =
      bestQuality == null
        ? stock
        : own
            .filter((entry) => entry.ore_quality === bestQuality)
            .reduce((sum, entry) => sum + entry.quantity, 0);

    rows.push({
      key,
      name,
      linkName,
      isGem: classifyMaterialForm({ name }) === "gem",
      rarity: classifyMaterialRarity(name),
      inStock,
      bestQuality,
      bestQuantity: Math.min(atBest, stock),
    });
  }
  return rows;
}

function sortRows(rows: StockRow[], key: SortKey, dir: SortDir): StockRow[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === "quality") {
      if (a.bestQuality == null && b.bestQuality != null) return 1;
      if (a.bestQuality != null && b.bestQuality == null) return -1;
      const byQuality = (a.bestQuality ?? 0) - (b.bestQuality ?? 0);
      if (byQuality !== 0) return sign * byQuality;
      return a.name.localeCompare(b.name);
    }
    return sign * a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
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
  const inStockCount = rows.filter((row) => row.inStock).length;
  const dirLabel =
    sortKey === "name"
      ? dir === "asc"
        ? "A to Z"
        : "Z to A"
      : dir === "asc"
        ? "Low to high"
        : "High to low";

  return (
    <div
      className="stock-lists"
      data-testid="stock-lists"
      title="Each cell: material, highest quality in storage, quantity in SCU at that quality (never more than what is left after crafts). Dimmed means none in storage."
    >
      <div className="stock-toolbar">
        <span className="stock-count">
          {inStockCount}/{rows.length} in storage
          <span className="stock-hint"> · names are shortened, hover for the full name</span>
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
      <ul className="stock-grid" aria-label="Refined materials and gems">
        {sorted.map((row) => (
          <li
            key={row.key}
            className={`stock-cell rarity-badge-${row.rarity}${row.inStock ? "" : " stock-cell-empty"}`}
          >
            <a
              className="stock-name storage-link"
              href={`#storage/${encodeURIComponent(row.linkName)}`}
              aria-label={row.name}
              title={`${row.name} · ${row.isGem ? "Gem" : "Refined"} · ${rarityLabel(row.rarity)}`}
            >
              <span className="stock-name-text" aria-hidden="true">
                {labels.get(row.name) ?? row.name}
              </span>
              {row.isGem ? (
                <span className="stock-gem" role="img" aria-label="Gem">
                  ◆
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
              title={`${row.inStock ? formatQty(row.bestQuantity) : "0"} SCU`}
            >
              {row.inStock ? formatQty(row.bestQuantity) : "0"}
              <span className="stock-unit"> SCU</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}