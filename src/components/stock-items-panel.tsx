"use client";

import { useMemo, useState } from "react";

import { AddStockForm, crewLabel, HoldingsList } from "@/components/holdings";
import { useMiningSearch } from "@/components/mining-search";
import type { Crewmate } from "@/lib/faction-types";
import type { InventoryRow } from "@/lib/inventory";
import { matchesCategory, NO_CATEGORIES, type CategorySelection } from "@/lib/item-category";
import { baseMaterialName, isGemName } from "@/lib/material-form";
import { matchesMaterialSearch, parseSearch } from "@/lib/material-search";
import { classifyMaterialRarity } from "@/lib/material-rarity";
import type { Holding, StockCategory } from "@/lib/stock-types";

type ItemRow = {
  key: string;
  name: string;
  kind: StockCategory;
  available: number;
  used: number;
  holdings: Holding[];
  sharedQuantity: number;
};

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

type SortMode = "stock" | "name-asc" | "name-desc" | "qty-desc" | "qty-asc" | "shared-desc";

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "stock", label: "In stock first" },
  { value: "name-asc", label: "Name (A to Z)" },
  { value: "name-desc", label: "Name (Z to A)" },
  { value: "qty-desc", label: "Quantity (most)" },
  { value: "qty-asc", label: "Quantity (least)" },
  { value: "shared-desc", label: "Shared (most)" },
];

function compareItems(a: ItemRow, b: ItemRow, mode: SortMode): number {
  const byName = a.name.localeCompare(b.name);
  switch (mode) {
    case "name-asc":
      return byName;
    case "name-desc":
      return -byName;
    case "qty-desc":
      return b.available - a.available || byName;
    case "qty-asc":
      return a.available - b.available || byName;
    case "shared-desc":
      return b.sharedQuantity - a.sharedQuantity || byName;
    default:
      return Number(b.available > 0) - Number(a.available > 0) || byName;
  }
}

export type StorageItem = { name: string; kind: StockCategory };

function itemKey(name: string, kind: StockCategory): string {
  return (kind === "material" ? baseMaterialName(name) : name.trim()).toLowerCase();
}

/** One table for every kind of stored item: materials, loot and crafted gear, with holders and sharing. */
export function StockItemsPanel({
  items,
  inventory,
  holdings,
  crewmates,
  itemCategory = NO_CATEGORIES,
}: {
  items: StorageItem[];
  inventory: InventoryRow[];
  holdings: Holding[];
  crewmates: Crewmate[];
  /** Sidebar category (see item-category.ts); null shows everything. */
  itemCategory?: CategorySelection;
}) {
  const query = useMiningSearch()?.query ?? "";
  const [showEmpty, setShowEmpty] = useState(true);
  const [sharedOnly, setSharedOnly] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("stock");

  const rows = useMemo(() => {
    const byKey = new Map<string, ItemRow>();
    const row = (name: string, kind: StockCategory): ItemRow => {
      const key = itemKey(name, kind);
      const existing = byKey.get(key) ?? {
        key,
        name: kind === "material" ? baseMaterialName(name) : name.trim(),
        kind,
        available: 0,
        used: 0,
        holdings: [],
        sharedQuantity: 0,
      };
      byKey.set(key, existing);
      return existing;
    };
    for (const item of items) row(item.name, item.kind);
    for (const holding of holdings) {
      const entry = row(holding.itemName, holding.category);
      entry.holdings.push(holding);
      if (holding.shared) entry.sharedQuantity += holding.quantity;
    }
    for (const item of inventory) {
      const entry =
        byKey.get(baseMaterialName(item.material_name).toLowerCase()) ??
        byKey.get(item.material_name.trim().toLowerCase());
      if (!entry) continue;
      entry.available += item.available_quantity;
      entry.used += item.used_quantity;
    }
    return [...byKey.values()];
  }, [items, holdings, inventory]);
  const emptyCount = rows.filter((r) => r.available <= 0).length;
  const visible = useMemo(() => {
    const search = parseSearch(query);
    return rows
      .filter((r) => matchesCategory(r.name, r.kind, itemCategory))
      .filter((r) => showEmpty || r.available > 0)
      .filter((r) => !sharedOnly || r.sharedQuantity > 0)
      .filter((r) =>
        matchesMaterialSearch(
          r.kind === "material"
            ? {
                name: r.name,
                rarity: classifyMaterialRarity(r.name),
                quality: null,
                isGem: isGemName(r.name),
              }
            : { name: r.name, rarity: "unknown", quality: null, isGem: false },
          search,
        ),
      )
      .sort((a, b) => compareItems(a, b, sortMode));
  }, [rows, query, showEmpty, sharedOnly, itemCategory, sortMode]);

  const selectedRow = selected
    ? rows.find((r) => r.key === selected)
    : undefined;

  return (
    <div className="storage" data-detail={selected ? "open" : "closed"}>
      <div className="storage-list-pane">
        <p className="help-text">
          Everything the org holds or could hold. Pick an item to see who holds it, add stock and share it with the guild.
        </p>
        <div className="storage-toolbar">
          <div className="filter-group" role="group" aria-label="Filters">
            <span className="filter-label">Show</span>
            <button
              type="button"
              aria-pressed={showEmpty}
              className={showEmpty ? "form-filter-btn active" : "form-filter-btn"}
              onClick={() => setShowEmpty((value) => !value)}
            >
              Empty ({emptyCount})
            </button>
            <button
              type="button"
              aria-pressed={sharedOnly}
              className={sharedOnly ? "form-filter-btn active" : "form-filter-btn"}
              onClick={() => setSharedOnly((value) => !value)}
            >
              Shared only
            </button>
          </div>
          <label className="storage-sort">
            <span className="filter-label">Sort by</span>
            <select
              aria-label="Sort by"
              data-testid="items-sort"
              value={sortMode}
              onChange={(event) => setSortMode(event.target.value as SortMode)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="help-text" role="status" data-testid="items-count">
          {visible.length} {visible.length === 1 ? "item" : "items"}
        </p>
        {visible.length === 0 ? (
          <p className="empty-state">No items match these filters or the search.</p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table storage-table" data-testid="items-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col" className="num">In storage</th>
                  <th scope="col">Held by</th>
                  <th scope="col" className="num">Shared</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => {
                  const holders = [
                    ...new Set(item.holdings.map((h) => crewLabel(crewmates, h.holderId))),
                  ];
                  return (
                    <tr
                      key={item.key}
                      className="storage-row"
                      data-selected={selectedRow?.key === item.key || undefined}
                      data-empty={item.available <= 0 || undefined}
                      onClick={() => setSelected(item.key)}
                    >
                      <td>
                        <button
                          type="button"
                          className="storage-link link-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelected(item.key);
                          }}
                        >
                          {item.name}
                        </button>
                      </td>
                      <td className="num">{formatQty(item.available)}</td>
                      <td>{holders.length > 0 ? holders.join(", ") : "–"}</td>
                      <td className="num">
                        {item.sharedQuantity > 0 ? (
                          <span className="source-tag">{formatQty(item.sharedQuantity)}</span>
                        ) : (
                          "–"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected ? (
        <div className="storage-detail-pane">
          <div className="detail-card" data-testid="items-detail">
            <div className="detail-head">
              <div className="detail-title">
                <h3>{selectedRow?.name ?? selected}</h3>
              </div>
              <button type="button" className="btn-ghost" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
            <dl className="detail-stats">
              <div>
                <dt>In storage</dt>
                <dd>{formatQty(selectedRow?.available ?? 0)}</dd>
              </div>
              <div>
                <dt>Used in crafts</dt>
                <dd>{formatQty(selectedRow?.used ?? 0)}</dd>
              </div>
            </dl>
            <h4 className="detail-heading">Held by</h4>
            <HoldingsList
              holdings={selectedRow?.holdings ?? []}
              crewmates={crewmates}
              empty="Nobody has logged any of this yet."
            />
            <h4 className="detail-heading">Add stock</h4>
            <AddStockForm
              category={selectedRow?.kind ?? "loot"}
              itemName={selectedRow?.name ?? selected}
              crewmates={crewmates}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
