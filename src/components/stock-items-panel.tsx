"use client";

import { useMemo, useState } from "react";

import { AddStockForm, crewLabel, HoldingsList } from "@/components/holdings";
import { useMiningSearch } from "@/components/mining-search";
import type { Crewmate } from "@/lib/faction-types";
import type { InventoryRow } from "@/lib/inventory";
import { matchesCategory, type CategoryKey } from "@/lib/item-category";
import { matchesMaterialSearch, parseSearch } from "@/lib/material-search";
import type { Holding, StockCategory } from "@/lib/stock-types";

type ItemRow = {
  name: string;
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

const CATEGORY_COPY: Record<
  Exclude<StockCategory, "material">,
  { singular: string; plural: string; help: string }
> = {
  loot: {
    singular: "loot item",
    plural: "loot items",
    help: "Armour, weapons, drops and scrip the Wikelo recipes ask for. Add what members hold and share it.",
  },
  crafted: {
    singular: "crafted item",
    plural: "crafted items",
    help: "Every blueprint output. Completing a craft adds the item to storage automatically.",
  },
};

/** Storage table for lootable and craftable items, with holders and sharing. */
export function StockItemsPanel({
  category,
  catalogNames,
  inventory,
  holdings,
  crewmates,
  itemCategory = null,
}: {
  category: Exclude<StockCategory, "material">;
  /** Sidebar category (see item-category.ts); null shows everything. */
  itemCategory?: CategoryKey;
  catalogNames: string[];
  inventory: InventoryRow[];
  holdings: Holding[];
  crewmates: Crewmate[];
}) {
  const copy = CATEGORY_COPY[category];
  const query = useMiningSearch()?.query ?? "";
  const [showEmpty, setShowEmpty] = useState(true);
  const [sharedOnly, setSharedOnly] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("stock");

  const rows = useMemo(() => {
    const byName = new Map<string, ItemRow>();
    const row = (name: string): ItemRow => {
      const key = name.toLowerCase();
      const existing = byName.get(key) ?? {
        name,
        available: 0,
        used: 0,
        holdings: [],
        sharedQuantity: 0,
      };
      byName.set(key, existing);
      return existing;
    };
    for (const name of catalogNames) row(name);
    for (const holding of holdings) {
      const entry = row(holding.itemName);
      entry.holdings.push(holding);
      if (holding.shared) entry.sharedQuantity += holding.quantity;
    }
    for (const item of inventory) {
      const entry = byName.get(item.material_name.toLowerCase());
      if (!entry) continue;
      entry.available = item.available_quantity;
      entry.used = item.used_quantity;
    }
    return [...byName.values()];
  }, [catalogNames, holdings, inventory]);

  const emptyCount = rows.filter((r) => r.available <= 0).length;
  const visible = useMemo(() => {
    const search = parseSearch(query);
    return rows
      .filter((r) => matchesCategory(r.name, category, itemCategory))
      .filter((r) => showEmpty || r.available > 0)
      .filter((r) => !sharedOnly || r.sharedQuantity > 0)
      .filter((r) =>
        matchesMaterialSearch(
          { name: r.name, rarity: "unknown", quality: null, isGem: false },
          search,
        ),
      )
      .sort((a, b) => compareItems(a, b, sortMode));
  }, [rows, query, showEmpty, sharedOnly, itemCategory, category, sortMode]);

  const selectedRow = selected
    ? rows.find((r) => r.name.toLowerCase() === selected.toLowerCase())
    : undefined;

  return (
    <div className="storage" data-detail={selected ? "open" : "closed"}>
      <div className="storage-list-pane">
        <p className="help-text">{copy.help}</p>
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
          {visible.length} {visible.length === 1 ? copy.singular : copy.plural}
        </p>
        {visible.length === 0 ? (
          <p className="empty-state">No {copy.plural} match these filters or the search.</p>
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
                      key={item.name}
                      className="storage-row"
                      data-selected={selectedRow?.name === item.name || undefined}
                      data-empty={item.available <= 0 || undefined}
                      onClick={() => setSelected(item.name)}
                    >
                      <td>
                        <button
                          type="button"
                          className="storage-link link-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelected(item.name);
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
              category={category}
              itemName={selectedRow?.name ?? selected}
              crewmates={crewmates}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
