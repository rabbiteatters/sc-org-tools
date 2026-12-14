"use client";

import { useMemo, useState } from "react";

import { HoldingAccessNotice, HoldingAccessProvider } from "@/components/holding-access";
import { CategoryBar } from "@/components/category-bar";
import { MiningSearchProvider, useMiningSearch } from "@/components/mining-search";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { StockItemsPanel } from "@/components/stock-items-panel";
import { StoragePanel } from "@/components/storage-panel";
import { OPEN_ACCESS, type HoldingAccess } from "@/lib/auth/account-types";
import type { Crewmate } from "@/lib/faction-types";
import { buildHoldings, materialInventory } from "@/lib/holdings";
import type { InventoryRow } from "@/lib/inventory";
import { buildCategoryTree, isMaterialsOnly, NO_CATEGORIES, type CategorySelection } from "@/lib/item-category";
import { inStockItems, itemDisplayName, itemKey, type StorageItem } from "@/lib/storage-items";
import type { MiningEntry } from "@/lib/mining-types";
import type { StockItem } from "@/lib/stock-types";

type StorageViewProps = {
  entries: MiningEntry[];
  /** All stocked names, materials and items alike. */
  inventory: InventoryRow[];
  stock: StockItem[];
  crewmates: Crewmate[];
  /** Minable and blueprint-ingredient materials. */
  materialNames: string[];
  /** Lootable items from the Wikelo recipes. */
  lootNames: string[];
  /** Craftable items: blueprint outputs. */
  craftedNames: string[];
  /** Who may hold, share or add stock. Open when Discord login is off. */
  access?: HoldingAccess;
};

const SEARCH_HINT =
  "Plain words match the item name. For materials: rare+ epic- (above / below) · rare++ epic-- (inclusive) · >900 <500 700-900 common-rare · b5+ b3-b6 · ore / gems · or / not: gems not common, epic or >900";

function StorageSearch() {
  const search = useMiningSearch();
  return (
    <div className="stock-searchbar storage-search-bar">
      <input
        type="search"
        className="stock-search"
        data-testid="storage-search"
        placeholder="Search storage: Quantainium, rifle, helmet, rare+…"
        title={SEARCH_HINT}
        aria-label="Filter storage"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={search?.query ?? ""}
        onChange={(event) => search?.setQuery(event.target.value)}
      />
    </div>
  );
}

export function StorageView({
  entries,
  inventory,
  stock,
  crewmates,
  materialNames,
  lootNames,
  craftedNames,
  access = OPEN_ACCESS,
}: StorageViewProps) {
  const [category, setCategory] = useState<CategorySelection>(NO_CATEGORIES);
  const [showEmpty, setShowEmpty] = useState(false);
  const holdings = useMemo(() => buildHoldings(entries, stock), [entries, stock]);
  const materials = useMemo(
    () => materialInventory(inventory, stock, entries),
    [inventory, stock, entries],
  );

  const items = useMemo<StorageItem[]>(() => {
    const seen = new Set<string>();
    const list: StorageItem[] = [];
    const add = (name: string, kind: StorageItem["kind"]) => {
      const key = itemKey(name, kind);
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push({ name: itemDisplayName(name, kind), kind });
    };
    for (const name of materialNames) add(name, "material");
    for (const row of materials) add(row.material_name, "material");
    for (const name of lootNames) add(name, "loot");
    for (const name of craftedNames) add(name, "crafted");
    for (const line of stock) add(line.item_name, line.category);
    return list;
  }, [materialNames, materials, lootNames, craftedNames, stock]);

  const stocked = useMemo(() => inStockItems(items, inventory), [items, inventory]);
  const listed = showEmpty ? items : stocked;
  const hiddenCount = items.length - stocked.length;
  const tree = useMemo(() => buildCategoryTree(listed, category), [listed, category]);
  const inMaterials = isMaterialsOnly(category);

  return (
    <MiningSearchProvider>
      <HoldingAccessProvider access={access}>
      <div className="app-shell">
        <SiteNav active="storage" />

        <PageHeader
          title="Org storage"
          description="Items the org has in storage: mined materials, loot and crafted gear. Members can hold stock and share it with the guild."
        />

        <HoldingAccessNotice />

        <Panel headingId="org-storage-heading" title="All items">
          <div className="storage-filterbar">
            <StorageSearch />
            <button
              type="button"
              className={showEmpty ? "form-filter-btn active" : "form-filter-btn"}
              aria-pressed={showEmpty}
              data-testid="show-empty"
              title="Also list items nobody holds yet, so you can add stock to them"
              onClick={() => setShowEmpty((value) => !value)}
            >
              Show empty ({hiddenCount})
            </button>
          </div>

          <div className="storage-browser">
            <CategoryBar
              label="Storage categories"
              tree={tree}
              total={listed.length}
              selected={category}
              onChange={setCategory}
            />
            <div id="storage-results">
              {listed.length === 0 ? (
                <p className="empty-state" data-testid="storage-empty">
                  Nothing is in storage yet. Use Show empty to pick an item and add stock.
                </p>
              ) : inMaterials ? (
                <StoragePanel
                  inventory={materials}
                  entries={entries}
                  catalogNames={materialNames}
                  includeEmpty={showEmpty}
                  holdings={holdings}
                  crewmates={crewmates}
                  category={category}
                />
              ) : (
                <StockItemsPanel
                  items={listed}
                  inventory={inventory}
                  holdings={holdings}
                  crewmates={crewmates}
                  itemCategory={category}
                />
              )}
            </div>
          </div>
        </Panel>

        <footer className="site-footer">
          Storage = logged minus used in crafts. Items with none in stock are hidden; use Show empty to add stock to one.
        </footer>
      </div>
      </HoldingAccessProvider>
    </MiningSearchProvider>
  );
}
