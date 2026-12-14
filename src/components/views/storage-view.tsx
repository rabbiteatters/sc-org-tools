"use client";

import { useMemo, useState } from "react";

import { CategorySidebar } from "@/components/category-sidebar";
import { MiningSearchProvider, useMiningSearch } from "@/components/mining-search";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SharedStockPanel } from "@/components/shared-stock-panel";
import { SiteNav } from "@/components/site-nav";
import { StockItemsPanel } from "@/components/stock-items-panel";
import { StoragePanel } from "@/components/storage-panel";
import type { Crewmate } from "@/lib/faction-types";
import { buildHoldings, materialInventory } from "@/lib/holdings";
import { buildCategoryTree, type CategoryKey } from "@/lib/item-category";
import { baseMaterialName } from "@/lib/material-form";
import type { InventoryRow } from "@/lib/inventory";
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

type StorageTab = "materials" | "loot" | "crafted" | "shared";

const TABS: { key: StorageTab; label: string }[] = [
  { key: "materials", label: "Materials" },
  { key: "loot", label: "Loot" },
  { key: "crafted", label: "Crafted" },
  { key: "shared", label: "Shared" },
];

const SEARCH_HINT =
  "Ranges: rare+ epic- (above / below) · rare++ epic-- (inclusive) · >900 <500 700-900 common-rare · b5+ b3-b6 · ore / gems · common + uncommon or common, uncommon = either · or / not: gems not common, epic or >900";

const PLACEHOLDERS: Record<StorageTab, string> = {
  materials: "Search materials: Quantainium, Legendary, rare+, >900…",
  loot: "Search loot items: Yormandi, scrip, medal…",
  crafted: "Search crafted items: rifle, helmet, cannon…",
  shared: "Search shared stock…",
};

function StorageSearch({ tab }: { tab: StorageTab }) {
  const search = useMiningSearch();
  return (
    <div className="stock-searchbar storage-search-bar">
      <input
        type="search"
        className="stock-search"
        data-testid="storage-search"
        placeholder={PLACEHOLDERS[tab]}
        title={tab === "materials" ? SEARCH_HINT : "Plain words match the item name."}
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
  const [tab, setTab] = useState<StorageTab>("materials");
  const [categories, setCategories] = useState<Record<string, CategoryKey>>({});
  const holdings = useMemo(() => buildHoldings(entries, stock), [entries, stock]);
  const materials = useMemo(
    () => materialInventory(inventory, stock, entries),
    [inventory, stock, entries],
  );
  const catalogByTab = useMemo(() => {
    const materialSet = new Map<string, string>();
    for (const name of [...materialNames, ...materials.map((row) => row.material_name)]) {
      const base = baseMaterialName(name);
      materialSet.set(base.toLowerCase(), base);
    }
    return {
      materials: [...materialSet.values()],
      loot: lootNames,
      crafted: craftedNames,
    };
  }, [materialNames, materials, lootNames, craftedNames]);
  const trees = useMemo(
    () => ({
      materials: buildCategoryTree(catalogByTab.materials, "materials"),
      loot: buildCategoryTree(catalogByTab.loot, "loot"),
      crafted: buildCategoryTree(catalogByTab.crafted, "crafted"),
    }),
    [catalogByTab],
  );
  const itemTab = tab === "shared" ? null : tab;
  const selectedCategory = itemTab ? (categories[itemTab] ?? null) : null;
  const sharedCount = holdings.filter((h) => h.shared && h.holderId).length;

  return (
    <MiningSearchProvider>
      <div className="app-shell">
        <SiteNav active="storage" />

        <PageHeader
          title="Org storage"
          description="Everything the org holds: mined materials, lootable and crafted items. Members can hold stock and share it with the guild."
        />

        <Panel headingId="org-storage-heading" title="All items">
          <div className="view-switch" role="tablist" aria-label="Storage categories">
            {TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                id={`storage-tab-${item.key}`}
                aria-selected={tab === item.key}
                aria-controls="storage-tabpanel"
                className={tab === item.key ? "btn-primary" : "btn-secondary"}
                onClick={() => setTab(item.key)}
              >
                {item.label}
                {item.key === "shared" ? ` (${sharedCount})` : ""}
              </button>
            ))}
          </div>

          <StorageSearch tab={tab} />

          <div className="storage-browser" data-sidebar={itemTab ? "" : undefined}>
            {itemTab ? (
              <CategorySidebar
                label={`${TABS.find((item) => item.key === itemTab)?.label} categories`}
                tree={trees[itemTab]}
                total={catalogByTab[itemTab].length}
                selected={selectedCategory}
                onSelect={(key) => setCategories((current) => ({ ...current, [itemTab]: key }))}
              />
            ) : null}
            <div
              id="storage-tabpanel"
              role="tabpanel"
              aria-labelledby={`storage-tab-${tab}`}
            >
              {tab === "materials" ? (
                <StoragePanel
                  inventory={materials}
                  entries={entries}
                  catalogNames={materialNames}
                  holdings={holdings}
                  crewmates={crewmates}
                  category={selectedCategory}
                />
              ) : null}
              {tab === "loot" || tab === "crafted" ? (
                <StockItemsPanel
                  key={tab}
                  category={tab}
                  catalogNames={tab === "loot" ? lootNames : craftedNames}
                  inventory={inventory}
                  holdings={holdings.filter((h) => h.category === tab)}
                  crewmates={crewmates}
                  itemCategory={selectedCategory}
                />
              ) : null}
              {tab === "shared" ? (
                <SharedStockPanel holdings={holdings} crewmates={crewmates} />
              ) : null}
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
