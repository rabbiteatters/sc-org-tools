"use client";

import { useMemo, useState } from "react";

import { CategorySidebar } from "@/components/category-sidebar";
import { MiningSearchProvider, useMiningSearch } from "@/components/mining-search";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { StockItemsPanel, type StorageItem } from "@/components/stock-items-panel";
import { StoragePanel } from "@/components/storage-panel";
import type { Crewmate } from "@/lib/faction-types";
import { buildHoldings, materialInventory } from "@/lib/holdings";
import type { InventoryRow } from "@/lib/inventory";
import { buildCategoryTree, type CategoryKey } from "@/lib/item-category";
import { baseMaterialName } from "@/lib/material-form";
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
}: StorageViewProps) {
  const [category, setCategory] = useState<CategoryKey>(null);
  const holdings = useMemo(() => buildHoldings(entries, stock), [entries, stock]);
  const materials = useMemo(
    () => materialInventory(inventory, stock, entries),
    [inventory, stock, entries],
  );

  const items = useMemo<StorageItem[]>(() => {
    const seen = new Set<string>();
    const list: StorageItem[] = [];
    const add = (name: string, kind: StorageItem["kind"]) => {
      const key = (kind === "material" ? baseMaterialName(name) : name.trim()).toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push({ name: kind === "material" ? baseMaterialName(name) : name.trim(), kind });
    };
    for (const name of materialNames) add(name, "material");
    for (const row of materials) add(row.material_name, "material");
    for (const name of lootNames) add(name, "loot");
    for (const name of craftedNames) add(name, "crafted");
    return list;
  }, [materialNames, materials, lootNames, craftedNames]);

  const tree = useMemo(() => buildCategoryTree(items), [items]);
  const inMaterials = category === "Materials" || (category?.startsWith("Materials/") ?? false);

  return (
    <MiningSearchProvider>
      <div className="app-shell">
        <SiteNav active="storage" />

        <PageHeader
          title="Org storage"
          description="Everything the org holds: mined materials, lootable and crafted items. Members can hold stock and share it with the guild."
        />

        <Panel headingId="org-storage-heading" title="All items">
          <StorageSearch />

          <div className="storage-browser" data-sidebar="">
            <CategorySidebar
              label="Storage categories"
              tree={tree}
              total={items.length}
              selected={category}
              onSelect={setCategory}
            />
            <div id="storage-results">
              {inMaterials ? (
                <StoragePanel
                  inventory={materials}
                  entries={entries}
                  catalogNames={materialNames}
                  holdings={holdings}
                  crewmates={crewmates}
                  category={category}
                />
              ) : (
                <StockItemsPanel
                  items={items}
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
          Storage = logged minus used in crafts. Empty rows are items with none in stock.
        </footer>
      </div>
    </MiningSearchProvider>
  );
}
