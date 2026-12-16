"use client";

import { useMemo, useState } from "react";

import { HoldingAccessNotice, HoldingAccessProvider } from "@/components/holding-access";
import { CategoryBar } from "@/components/category-bar";
import { DataSourceInfo } from "@/components/data-source-info";
import { AddStockForm } from "@/components/holdings";
import { MiningForm } from "@/components/mining-form";
import { MiningSearchProvider, useMiningSearch } from "@/components/mining-search";
import { RefineSettingsProvider } from "@/components/refine-lot";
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
import type { LocationOption } from "@/lib/location-types";
import type { MinablesPayload } from "@/lib/minable-types";
import type { OreQualityPayload } from "@/lib/ore-quality-types";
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
  /** Refined prices and UEX refinery bonuses for the refine dialog. */
  minables: MinablesPayload;
  oreQuality: OreQualityPayload;
  locations: LocationOption[];
  baseLocation: string | null;
  viewOrgSid?: string | null;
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
  minables,
  oreQuality,
  locations,
  baseLocation,
  viewOrgSid = null,
}: StorageViewProps) {
  const [pickedUp, setPickedUp] = useState<{ material: string | null; nonce: number } | null>(
    null,
  );
  const [addItemOpen, setAddItemOpen] = useState(false);
  const openPickedUp = (material: string | null) => {
    setAddItemOpen(false);
    setPickedUp((current) => ({ material, nonce: (current?.nonce ?? 0) + 1 }));
  };
  const openAddItem = () => {
    setPickedUp(null);
    setAddItemOpen(true);
  };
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

  const itemSuggestions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const name of [...materialNames, ...lootNames, ...craftedNames, ...stock.map((s) => s.item_name)]) {
      const trimmed = name.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) seen.set(key, trimmed);
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }, [materialNames, lootNames, craftedNames, stock]);

  const stocked = useMemo(() => inStockItems(items, inventory), [items, inventory]);
  const listed = showEmpty ? items : stocked;
  const hiddenCount = items.length - stocked.length;
  const tree = useMemo(() => buildCategoryTree(listed, category), [listed, category]);
  const inMaterials = isMaterialsOnly(category);

  return (
    <MiningSearchProvider>
      <HoldingAccessProvider access={access}>
      <RefineSettingsProvider baseLocation={baseLocation} minables={minables}>
      <div className="app-shell">
        <SiteNav active="storage" />

        <PageHeader
          title="Org storage"
          description="Any in-game items the org holds: mined materials, loot, crafted gear, or typed-in stock. Members can hold lines and share them with the guild."
        />

        <HoldingAccessNotice />

        <Panel headingId="org-storage-heading" title="All items">
          <div className="storage-filterbar">
            <StorageSearch />
            <button
              type="button"
              className="btn-primary"
              data-testid="add-item"
              aria-expanded={addItemOpen}
              onClick={() => (addItemOpen ? setAddItemOpen(false) : openAddItem())}
            >
              Add item
            </button>
            <button
              type="button"
              className="btn-secondary"
              data-testid="add-picked-up"
              aria-expanded={pickedUp != null}
              onClick={() => (pickedUp ? setPickedUp(null) : openPickedUp(null))}
            >
              Add picked up
            </button>
            <button
              type="button"
              className={showEmpty ? "form-filter-btn active" : "form-filter-btn"}
              aria-pressed={showEmpty}
              data-testid="show-empty"
              title="Also list catalog items nobody holds yet, so you can add stock to them"
              onClick={() => setShowEmpty((value) => !value)}
            >
              Show empty ({hiddenCount})
            </button>
          </div>

          {addItemOpen ? (
            <section
              className="picked-up-panel"
              aria-labelledby="add-item-heading"
              data-testid="add-item-form"
            >
              <div className="picked-up-head">
                <h3 id="add-item-heading">Add item</h3>
                <div className="picked-up-actions">
                  <button type="button" className="btn-ghost" onClick={() => setAddItemOpen(false)}>
                    Close
                  </button>
                </div>
              </div>
              <p className="help-text">
                Log any Star Citizen item by name. Suggestions cover known materials, loot and
                crafts; you can still save names that are not in the catalog.
              </p>
              <AddStockForm
                allowAnyItem
                category="loot"
                suggestions={itemSuggestions}
                crewmates={crewmates}
                selectedOrgSid={viewOrgSid}
                onAdded={() => setAddItemOpen(false)}
              />
            </section>
          ) : null}

          {pickedUp ? (
            <section className="picked-up-panel" aria-labelledby="picked-up-heading" data-testid="picked-up-form">
              <div className="picked-up-head">
                <h3 id="picked-up-heading">Add picked up stock</h3>
                <div className="picked-up-actions">
                  <DataSourceInfo minables={minables} oreQuality={oreQuality} />
                  <button type="button" className="btn-ghost" onClick={() => setPickedUp(null)}>
                    Close
                  </button>
                </div>
              </div>
              <p className="help-text">
                Ore or gems picked up rather than mined. Quality is fixed at 0 or 500.
              </p>
              <MiningForm
                key={pickedUp.nonce}
                source="picked_up"
                initialMaterial={pickedUp.material}
                minables={minables}
                oreQuality={oreQuality}
                locations={locations}
                selectedOrgSid={viewOrgSid}
              />
            </section>
          ) : null}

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
                  Nothing is in storage yet. Use Add item for any in-game name, or Show empty to
                  pick from the catalog.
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
                  onAddPickedUp={openPickedUp}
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
          Storage = logged minus used in crafts. Empty catalog rows stay hidden; use Add item for
          any in-game name, or Show empty to stock a known catalog item.
        </footer>
      </div>
      </RefineSettingsProvider>
      </HoldingAccessProvider>
    </MiningSearchProvider>
  );
}
